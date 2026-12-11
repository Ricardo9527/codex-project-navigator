"""Map Git linked checkouts to registered project roots and retain delivery provenance."""
from functools import lru_cache
import os
from pathlib import Path
import subprocess


def _git(path, *args):
    return subprocess.run(['git', '-C', str(path), *args], capture_output=True)


def checkouts(path):
    result = _git(path, 'worktree', 'list', '--porcelain', '-z')
    trees = []
    if result.returncode == 0:
        for block in result.stdout.split(b'\0\0'):
            fields = dict(os.fsdecode(line).partition(' ')[::2] for line in block.split(b'\0') if line)
            if 'worktree' in fields:
                trees.append(fields)
    return trees


@lru_cache(maxsize=256)
def _linked_root(root, gitfile_stamp):
    trees = checkouts(root)
    if trees and any(Path(t['worktree']).resolve() == root for t in trees[1:]):
        return Path(trees[0]['worktree']).resolve()


def counterpart(path):
    """Return the corresponding primary-checkout path, preserving nested project boundaries."""
    path = Path(path).resolve()
    for root in (path, *path.parents):
        marker = root/'.git'
        if marker.is_dir():
            break
        if marker.is_file():
            main = _linked_root(root, marker.stat().st_mtime_ns)
            if main:
                return main/path.relative_to(root)
            break
    return path


def project_checkout(project, cwd):
    canonical = Path(project['path']).resolve()
    here = Path(cwd).resolve()
    mapped = counterpart(here)
    registered = counterpart(canonical)
    if mapped.is_relative_to(registered):
        depth = len(mapped.relative_to(registered).parts)
        return here.parents[depth-1] if depth else here
    return canonical


def has_linked_checkouts(checkout):
    result=_git(checkout,'rev-parse','--git-path','worktrees')
    return result.returncode==0 and (Path(checkout)/os.fsdecode(result.stdout).rstrip('\n')).is_dir()


def delivery_source(checkout, path, delivered_at=None):
    result = _git(checkout, 'rev-parse', '--show-toplevel')
    if result.returncode:
        return None
    root = Path(os.fsdecode(result.stdout).rstrip('\n')).resolve()
    branch = _git(root, 'symbolic-ref', '--short', '-q', 'HEAD').stdout.decode().strip()
    head = _git(root, 'rev-parse', '--verify', 'HEAD').stdout.decode().strip()
    basis = 'registered'
    if delivered_at and head:
        historical = _git(root, 'rev-parse', '--verify', 'HEAD@{'+delivered_at+'}')
        if historical.returncode or historical.stderr:
            return {'root':str(root),'status':'unknown','basis':'delivery'}
        head = historical.stdout.decode().strip()
        switches = _git(root,'reflog','show','--since='+delivered_at,
                        '--grep-reflog=^checkout: moving from ','--format=%gs','HEAD').stdout.decode().splitlines()
        if switches:
            branch = switches[-1].removeprefix('checkout: moving from ').partition(' to ')[0]
            if branch == head or head.startswith(branch) or branch == 'HEAD':
                branch = ''
        from datetime import datetime
        if path.stat().st_mtime > datetime.fromisoformat(delivered_at.replace('Z','+00:00')).timestamp():
            return {'root':str(root),'branch':branch,'head':head,'status':'unknown','basis':'delivery'}
        basis = 'delivery'
    info = {'root': str(root), 'branch': branch, 'head': head, 'basis': basis, 'status': 'external'}
    if path.is_relative_to(root):
        name = str(path.relative_to(root))
        info.update(path=name, status='uncommitted')
        if head and _git(root, 'cat-file', '-e', head+':'+path.relative_to(root).as_posix()).returncode == 0:
            if _git(root, '--literal-pathspecs', 'diff', '--quiet', head, '--', name).returncode == 0 and _git(root,'--literal-pathspecs','ls-files','--error-unmatch','--',name).returncode == 0:
                info.update(status='committed', commit=head)
    return info


def registered_owner(cwd, projects):
    path = counterpart(cwd)
    matches = [(len(root.parts), project['id']) for project in projects
               if path.is_relative_to(root := counterpart(project['path']))]
    return max(matches)[1] if matches else None


def legacy_delta(project_dir, merge_base, previous_digest, current_record):
    """Present only branch-side card/category edits for agent-assisted three-way review."""
    import hashlib
    import json
    from project_records import record_path
    path = record_path({'path':str(project_dir)})
    if not path.is_file():
        return None, None
    raw = path.read_bytes()
    digest = hashlib.sha256(raw).hexdigest()
    if digest == previous_digest:
        return digest, None
    prefix = os.fsdecode(_git(project_dir, 'rev-parse', '--show-prefix').stdout).rstrip('\n')
    original = _git(project_dir, 'show', f'{merge_base}:{prefix}.project-library/record.json') if merge_base else None
    try:
        before = json.loads(original.stdout) if original and original.returncode == 0 else {}
        branch = json.loads(raw)
    except (UnicodeDecodeError,ValueError):
        return digest, {'path':str(path),'base':merge_base,'digest':digest,'error':'记录包含未解决的冲突或无效 JSON，请核对。'}
    changes = []
    for kind in ('categories', 'cards'):
        base = {item['id']: item for item in before.get(kind, [])}
        main = {item['id']: item for item in current_record.get(kind, [])}
        for item in branch.get(kind, []):
            key = item['id']
            changed = [field for field in set(item) | set(base.get(key, {}))
                       if item.get(field) != base.get(key, {}).get(field)
                       and item.get(field) != main.get(key, {}).get(field)]
            if changed:
                changes.append({'kind': kind, 'id': key, 'fields': sorted(changed),
                                'conflicts': sorted(field for field in changed
                                    if main.get(key, {}).get(field) != base.get(key, {}).get(field))})
        for key in base.keys() - {item['id'] for item in branch.get(kind, [])}:
            if key in main:
                changes.append({'kind': kind, 'id': key, 'removedInBranch': True})
    return digest, {'path': str(path), 'base': merge_base, 'digest': digest, 'changes': changes} if changes else None


def recorded_stamps(record):
    return {(d['path'],tuple(d['fileStamp'])) for card in record.get('cards',[])
            for resource in card['resources'] for d in resource.get('deliveries',[])
            if d.get('path') and d.get('fileStamp')}


def drop_recorded(delta, root, saved):
    return {k:v for k,v in delta.items() if not v or (str(root/k),tuple(v[1:])) not in saved}


def review_trees(project, state, record, main_head, covered, working_stamps, saved):
    """Freeze each checkout independently; Git reachability and file changes have separate cursors."""
    trees = checkouts(project['path'])
    if len(trees) < 2:
        return [], {}
    from project_records import git
    root = Path(project['path']).resolve()
    primary = Path(git(project,'rev-parse','--show-toplevel').stdout.strip()).resolve()
    subdir = root.relative_to(primary)
    old = state.get('worktrees', {})
    pending, snapshots = [], {}
    for tree in trees:
        directory = (Path(tree['worktree'])/subdir).resolve()
        head = tree.get('HEAD')
        if directory == root or not head or not directory.is_dir() or 'prunable' in tree or 'bare' in tree:
            continue
        other = {**project, 'path': str(directory)}
        key = str(directory)
        previous = old.get(key, {})
        base = git(other,'merge-base',main_head,head,check=False).stdout.strip() if main_head else ''
        exclude = [ref for ref in (main_head,previous.get('head')) if ref and
                   git(other,'cat-file','-e',ref+'^{commit}',check=False).returncode == 0]
        lines = git(other,'log','--reverse','--format=%H %s',head,*['^'+ref for ref in exclude],
                    '--','.',':(exclude).project-library/**').stdout.splitlines()
        commits = [line for line in lines if line.split(' ',1)[0] not in covered]
        working = working_stamps(other)
        prior = previous.get('working', {})
        delta = {k:working.get(k) for k in sorted(working.keys() | prior.keys()) if working.get(k)!=prior.get(k)}
        delta=drop_recorded(delta,Path(tree['worktree']).resolve(),saved)
        record_path=directory/'.project-library/record.json'
        stat=record_path.stat() if record_path.is_file() else None
        record_stamp=[stat.st_size,stat.st_mtime_ns] if stat else None
        if record_stamp and record_stamp==previous.get('legacyStamp'):
            digest,legacy=previous.get('legacyDigest'),None
        else:
            digest,legacy=legacy_delta(directory,base,previous.get('legacyDigest'),record)
        snapshots[key] = {'head':head,'working':working,'legacyDigest':digest,'legacyStamp':record_stamp}
        if digest == previous.get('legacyDigest') and previous.get('legacyReview'):
            snapshots[key]['legacyReview'] = previous['legacyReview']
        if commits or delta or legacy:
            pending.append({'path':key,'branch':tree.get('branch','').removeprefix('refs/heads/'),
                            'head':head,'commits':commits,'workingTree':delta,'legacyRecord':legacy})
            covered.update(line.split(' ',1)[0] for line in commits)
    return pending, snapshots
