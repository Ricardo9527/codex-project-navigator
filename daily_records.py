"""Small, scoped daily maintenance forms over the existing project record."""
from copy import deepcopy
from datetime import datetime
import hashlib
import json
from pathlib import Path
import shutil
import tempfile
import project_worktrees as trees
import uuid
import conversation_assets
import project_records as records
from content_pages import resource_path
from daily_delivery import require_delivery
from file_versions import cached_fingerprint, fingerprint, version_stamp
from project_resources import attach_delivery


def _scope_path(hub, identity):
    return hub.data_dir/'daily-records'/(str(uuid.UUID(identity))+'.json')


def _card_view(card):
    return {k:card[k] for k in ['id','title','summary','categoryIds','sections']}



def _filter_assets(hub, project, record, assets, since):
    # Build metadata indexes once, including files already registered on other cards.
    known={};by_path={};by_size={}
    for card in record['cards']:
        for resource in card['resources']:
            for delivery in resource.get('deliveries',[]):
                if delivery.get('assetId'):
                    known.setdefault(delivery['assetId'],[]).append((card,resource,delivery.get('fingerprint')))
            target=resource_path(project,resource,record)
            by_path.setdefault(target,[]).append((card,resource))
            if target.is_file():by_size.setdefault(target.stat().st_size,[]).append((card,resource,target))
    pending=[];repairs=[];skipped=0
    for asset in assets:
        path=Path(asset['path']).resolve();candidates=known.get(asset['id'],[])
        digest=cached_fingerprint(hub,path) if path.is_file() else None
        matched=None
        for card,resource,saved_digest in candidates:
            target=resource_path(project,resource,record)
            if saved_digest and (digest is None or digest==saved_digest) and target.is_file() and cached_fingerprint(hub,target)==saved_digest:
                matched=(card,resource);break
        if matched:
            skipped+=1;continue
        if candidates:
            pending.append({**asset,'reason':'content_changed_or_missing'});continue
        recent=datetime.fromisoformat(asset['deliveredAt'].replace('Z','+00:00')).timestamp()>since
        changed=False
        for card,resource in by_path.get(path,[]):
            if not path.is_file():continue
            saved={d['fingerprint'] for d in resource.get('deliveries',[]) if d.get('fingerprint')}
            if resource.get('acceptedFingerprint'):saved.add(resource['acceptedFingerprint'])
            previous=record.get('reviewState',{}).get('resources',{}).get(card['id']+'/'+resource['id'])
            stat=path.stat()
            changed=(bool(saved) and digest not in saved) or (not saved and previous is not None and previous!=[stat.st_size,stat.st_mtime_ns])
            if changed:break
            if saved or previous==[stat.st_size,stat.st_mtime_ns]:matched=(card,resource);break
        if recent and digest and not matched and not changed and trees.counterpart(path)==path:
            for card,resource,target in by_size.get(path.stat().st_size,[]):
                if target!=path and cached_fingerprint(hub,target)==digest:
                    matched=(card,resource);break
        if matched:
            card,resource=matched
            if all(asset['origin'].get(k) for k in ['threadId','turnId','itemId']):
                repairs.append({'cardId':card['id'],'resourceId':resource['id'],'asset':asset})
                skipped+=1
            elif recent:pending.append({**asset,'reason':'source_incomplete'})
        elif recent or changed:
            pending.append({**asset,'reason':'new_or_changed'})
    return pending,repairs,skipped


def prepare(hub, project, args):
    if args.get('scopeId'):
        scope=json.loads(_scope_path(hub,args['scopeId']).read_text())
        if scope['projectId']!=project['id']:raise ValueError('维护表单不属于当前项目。')
        require_delivery(hub,scope['threadId'],args.get('callerThreadId'))
    else:
        require_delivery(hub,args['threadId'],args.get('callerThreadId'))
        thread=hub.thread(args['threadId'])
        if hub.owner(thread['cwd'],thread['project_id'])!=project['id']:raise ValueError('对话不属于当前项目。')
        records.ensure(project)
        path=records.record_path(project);record=json.loads(path.read_text())
        checkout=trees.project_checkout(project,thread['cwd'])
        requested=set(args.get('cardIds',[]))
        if args.get('cardId'):requested.add(args['cardId'])
        selected_cards=[_card_view(c) for c in record['cards'] if c['id'] in requested]
        if requested-{c['id'] for c in selected_cards}:raise ValueError('找不到请求的卡片。')
        selected=next((c for c in record['cards'] if c['id']==args.get('cardId')),None)
        if args.get('cardId') and selected is None:raise ValueError('找不到卡片。')
        since=record.get('reviewedThreads',{}).get(thread['id'],0);until=thread['updated_at']
        assets=[]
        for asset in conversation_assets.thread_assets(hub,thread['id']):
            when=asset.get('deliveredAt')
            if asset['kind']=='reference' or not when:continue
            timestamp=datetime.fromisoformat(when.replace('Z','+00:00')).timestamp()
            if timestamp < until+1:assets.append({**asset,'preparedStamp':version_stamp(asset['path'])})
        # Freeze the latest precise chat delivery per path, even if pagination or
        # registration filters omit it from the list shown to the agent.
        file_origins={}
        for asset in assets:
            if asset['preparedStamp'] and asset['origin'].get('turnId') and asset['origin'].get('itemId'):
                file_origins.setdefault(str(Path(asset['path']).resolve()),asset)
        if args.get('includeRegistered'):
            assets=[a for a in assets if datetime.fromisoformat(a['deliveredAt'].replace('Z','+00:00')).timestamp()>since]
            repairs=[];skipped=0
        else:assets,repairs,skipped=_filter_assets(hub,project,record,assets,since)
        scope={'scopeId':str(uuid.uuid4()),'projectId':project['id'],'threadId':thread['id'],
               'worktreePath':str(checkout),'worktreeHead':records.git({'path':str(checkout)},'rev-parse','--verify','HEAD',check=False).stdout.strip(),
               'worktreeBranch':records.git({'path':str(checkout)},'branch','--show-current',check=False).stdout.strip(),'threadTitle':thread['title'],'reviewedUntil':since,'updated_at':until,
               'categories':record['categories'],'card':_card_view(selected) if selected else None,'selectedCards':selected_cards,
               'cards':[{'id':c['id'],'title':c['title'],'categoryIds':c['categoryIds']} for c in record['cards']],
               'fileOrigins':file_origins,'assets':assets,'matchedDeliveries':repairs,'skippedRegistered':skipped,'sourceLinksToAdd':len(repairs)}
        folder=hub.data_dir/'daily-records';folder.mkdir(exist_ok=True)
        _scope_path(hub,scope['scopeId']).write_text(json.dumps(scope,ensure_ascii=False))
    offset=args.get('offset',0)
    if type(offset) is not int or not 0<=offset<=len(scope['assets']):raise ValueError('成果读取位置无效。')
    result={k:v for k,v in scope.items() if k not in {'assets','matchedDeliveries','fileOrigins'}}
    result['assets']=[{'assetId':a['id'],'name':Path(a['path']).name,'deliveredAt':a['deliveredAt'],
                      'path':a['path'],'reason':a.get('reason','requested'),'turnId':a['origin'].get('turnId'),'exists':Path(a['path']).is_file()} for a in scope['assets'][offset:offset+30]]
    result.update(assetCount=len(scope['assets']),nextOffset=offset+30 if offset+30<len(scope['assets']) else None)
    return result


def _add_category(record, category):
    current=next((c for c in record['categories'] if c['id']==category['id']),None)
    if current:
        if current['title']!=category['title'] or current.get('parentId')!=category.get('parentId'):
            raise ValueError('分类已存在且定义不同：'+category['id'])
    else:record['categories'].append({**category,'description':category.get('description','')})


def _match_file(hub, project, record, card, path):
    """Only same-card files of the same size are candidates; hashes are persistent."""
    size=path.stat().st_size
    candidates=[]
    for resource in card['resources']:
        target=resource_path(project,resource,record)
        if target==path:return resource
        if target.is_file() and target.stat().st_size==size:candidates.append((resource,target))
    if candidates:
        digest=cached_fingerprint(hub,path)
        for resource,target in candidates:
            if cached_fingerprint(hub,target)==digest:return resource
    return None


def _attach(hub, project, record, card, asset, label, checkout=None):
    source=Path(asset['path']).resolve()
    if not source.is_file():raise ValueError('本次成果文件不存在：'+str(source))
    root=Path(project['path']).resolve()
    file_tree=trees.project_checkout(project,source.parent)
    in_tree=source.is_relative_to(file_tree) and hub.owner(str(source.parent))==project['id']
    provenance=trees.delivery_source(file_tree if in_tree else checkout or root,source,
                                     asset.get('deliveredAt') if asset['origin'].get('itemId') else None)
    original=deepcopy(asset)
    if provenance:
        original['origin']={**original['origin'],'worktree':provenance}
    asset=original
    linked=file_tree!=root and in_tree
    generated=source.is_relative_to((Path.home()/'.codex/generated_images').resolve())
    initial_stamp=version_stamp(source)
    digest=cached_fingerprint(hub,source)
    snapshot=linked or (in_tree and trees.has_linked_checkouts(file_tree))
    if snapshot or generated:
        # Content-addressed storage survives checkout removal and deduplicates across cards.
        folder=root/('.project-library/deliveries' if snapshot else 'assets/deliveries')
        target=(folder/digest[7:9]/(digest[7:]+source.suffix)).resolve()
        if not target.is_relative_to(root):raise ValueError('成果目录越出项目。')
        target.parent.mkdir(parents=True,exist_ok=True)
        if not target.exists():
            with tempfile.NamedTemporaryFile(dir=target.parent,delete=False) as f:
                temp=Path(f.name)
            try:
                shutil.copyfile(source,temp)
                if fingerprint(temp)!=digest:raise ValueError('复制时源文件已变化，请重新登记。')
                temp.replace(target)
            finally:temp.unlink(missing_ok=True)
        elif cached_fingerprint(hub,target)!=digest:raise ValueError('已保存的成果副本内容已改变。')
        asset={**original,'id':original['id']+'-'+digest[7:19],'path':str(target)}
        existing=next((r for r in card['resources'] if resource_path(project,r,record)==target),None)
        if existing is None and in_tree and not linked:
            existing=next((r for r in card['resources'] if resource_path(project,r,record)==source),None)
            if existing:
                existing.update(path=str(target.relative_to(root)),source='project')
    else:
        existing=_match_file(hub,project,record,card,source)
    if existing is None:
        existing=attach_delivery(project,record,card,asset,label or source.stem)
    else:
        existing.setdefault('deliveries',[])
        old_origin=existing.get('origin')
        if old_origin and old_origin!=original['origin'] and not any(d['origin']==old_origin for d in existing['deliveries']):
            existing['deliveries'].append({'origin':old_origin,'deliveredAt':existing.get('deliveredAt')})
        previous_time=existing.get('deliveredAt')
        precise_source=original['origin'].get('itemId') and not (old_origin or {}).get('itemId')
        if (precise_source or not previous_time or
                datetime.fromisoformat(original['deliveredAt'].replace('Z','+00:00')) >=
                datetime.fromisoformat(previous_time.replace('Z','+00:00'))):
            existing.update(origin=original['origin'],deliveredAt=original['deliveredAt'])
    stat=source.stat()
    if version_stamp(source)!=initial_stamp:raise ValueError('成果在登记期间已变化，请重新准备。')
    delivery={'fileStamp':[stat.st_size,stat.st_mtime_ns],'assetId':original['id'],'path':original['path'],'origin':original['origin'],
              'deliveredAt':original['deliveredAt'],'fingerprint':digest}
    entries=existing.setdefault('deliveries',[])
    if not any(d.get('assetId')==delivery['assetId'] and d.get('fingerprint')==delivery['fingerprint'] and d.get('origin')==delivery['origin'] for d in entries):entries.append(delivery)
    return existing['id']


def submit(hub, project, args):
    scope=json.loads(_scope_path(hub,args['scopeId']).read_text())
    if scope['projectId']!=project['id']:raise ValueError('维护表单不属于当前项目。')
    require_delivery(hub,scope['threadId'],args.get('callerThreadId'))
    coverage_mode=args.get('threadCoverage')
    if coverage_mode not in {'complete','unchanged'}:raise ValueError('请明确本次聊天覆盖为 complete 或 unchanged。')
    updates=args.get('updates')
    if not isinstance(updates,list):raise ValueError('updates 必须是数组；无卡片变化可填 []。')
    digest=hashlib.sha256(json.dumps({k:v for k,v in args.items() if k not in {'projectId','callerThreadId'}},sort_keys=True,ensure_ascii=False).encode()).hexdigest()
    thread=hub.thread(scope['threadId'])
    assets={a['id']:a for a in scope['assets']}
    path=records.record_path(project)
    with records.locked(project):
        record=json.loads(path.read_text())
        prior=record.get('dailyReceipts',{}).get(scope['scopeId'])
        if prior:
            if prior['digest']!=digest:raise ValueError('此表单已提交；修改内容请重新准备表单。')
            return {'saved':True,'replayed':True,'cardIds':prior['cardIds'],'revision':records.revision(path)}
        if hub.owner(thread['cwd'],thread['project_id'])!=project['id']:raise ValueError('对话不属于当前项目。')
        checkout=trees.project_checkout(project,thread['cwd'])
        if scope.get('worktreePath',str(checkout))!=str(checkout):
            raise ValueError('工作树已变化，请重新准备表单。')
        if 'worktreeHead' in scope and (args.get('commits') or any(u.get('files') or u.get('deliveries') for u in updates)):
            source_project={'path':str(checkout)}
            if scope['worktreeBranch']!=records.git(source_project,'branch','--show-current',check=False).stdout.strip() or scope['worktreeHead']!=records.git(source_project,'rev-parse','--verify','HEAD',check=False).stdout.strip():
                raise ValueError('准备后工作树已切换版本，请重新准备表单。')
        known_checkout=Path(thread['cwd']).resolve().is_relative_to(checkout)
        if not known_checkout and args.get('commits'):raise ValueError('来源工作树已不可定位，无法验证提交。')
        current=record.get('reviewedThreads',{}).get(scope['threadId'],0)
        if coverage_mode=='complete' and current!=scope['reviewedUntil']:
            raise ValueError('聊天处理位置已变化，请重新准备表单；本次未保存。')
        for category in args.get('categories',[]):_add_category(record,category)
        changed=[];resource_ids=[]
        for index,update in enumerate(updates):
            card_id=update.get('cardId')
            card=next((c for c in record['cards'] if c['id']==card_id),None) if card_id else None
            changes=update.get('changes',{})
            if card_id and card is None:raise ValueError('找不到卡片：'+card_id)
            if not card_id:
                if not all(changes.get(k) for k in ['title','summary','categoryId']):
                    raise ValueError('新卡片必须填写 title、summary、categoryId。')
                card={'id':'daily-'+scope['scopeId'][:12]+'-'+str(index),'title':changes['title'],'summary':changes['summary'],
                      'categoryIds':[changes['categoryId']],'kind':'工作','icon':'file','caption':'',
                      'resources':[],'sources':[],'sections':[],'records':[],'requirements':[],'related':[]}
                record['cards'].append(card)
            else:
                base=next((c for c in scope['selectedCards'] if c['id']==card_id),None)
                if changes and (not base or base['id']!=card_id):
                    raise ValueError('修改现有卡片前，请在准备表单时指定该 cardId。')
                for key,value in changes.items():
                    field='categoryIds' if key=='categoryId' else 'sections' if key=='notes' else key
                    if key not in {'title','summary','categoryId','notes'}:raise ValueError('不支持的卡片修改字段：'+key)
                    desired=[value] if key=='categoryId' else value
                    if key=='notes':
                        desired=[s for s in card['sections'] if s['title']!='当前情况']+[{'title':'当前情况','paragraphs':value}]
                    if field in card.get('manualFields',[]) and card[field]!=desired:raise ValueError('请保留用户修改的字段：'+field)
                    if card[field]!=base[field] and card[field]!=desired:raise ValueError('卡片字段已变化：'+field+'；本次未保存。')
                    card[field]=desired
            if not card_id and 'notes' in changes:card['sections']=[{'title':'当前情况','paragraphs':changes['notes']}]
            if not any(s['id']==thread['id'] for s in card['sources']):
                card['sources'].append({'id':thread['id'],'title':thread['title'],'label':'相关工作对话'})
            for delivery in update.get('deliveries',[]):
                asset=assets.get(delivery['assetId'])
                if asset is None:raise ValueError('交付不在本次固定范围内：'+delivery['assetId'])
                origin=asset['origin']
                if version_stamp(asset['path'])!=asset['preparedStamp']:raise ValueError('交付文件在准备表单后已变化，请重新准备。')
                if not all(origin.get(k) for k in ['threadId','turnId','itemId']):
                    raise ValueError('本次交付缺少消息定位，请使用 files 登记并明确来源缺失原因。')
                resource_ids.append(_attach(hub,project,record,card,asset,delivery.get('label'),checkout))
            for item in update.get('files',[]):
                value=Path(item['path']).expanduser()
                if not value.is_absolute() and not known_checkout:raise ValueError('来源工作树已不可定位，请提供真实文件绝对路径。')
                source=(checkout/value).resolve()
                if not source.is_file():raise ValueError('导入文件不存在：'+str(source))
                if item.get('external') is not True and hub.owner(str(source.parent))!=project['id']:
                    raise ValueError('导入外部文件需明确 external=true。')
                delivery=scope.get('fileOrigins',{}).get(str(source))
                if delivery:
                    if version_stamp(source)!=delivery['preparedStamp']:
                        raise ValueError('交付文件在准备表单后已变化，请重新准备。')
                    published=datetime.fromisoformat(delivery['deliveredAt'].replace('Z','+00:00'))
                    # A path reused for a newer, undelivered version is an import.
                    if source.stat().st_mtime <= published.timestamp():
                        resource_ids.append(_attach(hub,project,record,card,delivery,item.get('label'),checkout))
                        continue
                if not item.get('sourceReason','').strip():raise ValueError('导入文件需填写来源说明 sourceReason。')
                # Imported files have a declared source, not a fabricated chat message.
                asset={'id':hashlib.sha256(str(source).encode()).hexdigest()[:24],'path':str(source),
                       'deliveredAt':datetime.fromtimestamp(source.stat().st_mtime).astimezone().isoformat(),
                       'origin':{'threadId':thread['id'],'sourceType':'import','reason':item['sourceReason']}}
                rid=_attach(hub,project,record,card,asset,item.get('label'),checkout)
                resource=next(r for r in card['resources'] if r['id']==rid)
                resource['sourceDeclaration']={'type':'import','reason':item['sourceReason']}
                resource_ids.append(rid)
            changed.append(card['id'])
        for match in scope.get('matchedDeliveries',[]):
            card=next((c for c in record['cards'] if c['id']==match['cardId']),None)
            resource=next((r for r in card['resources'] if r['id']==match['resourceId']),None) if card else None
            asset=match['asset']
            if resource is None or version_stamp(asset['path'])!=asset['preparedStamp']:
                raise ValueError('自动关联的成果已变化，请重新准备表单。')
            if _match_file(hub,project,record,card,Path(asset['path']).resolve()) is not resource:
                raise ValueError('自动关联的文件内容已变化，请重新准备表单。')
            _attach(hub,project,record,card,asset,None)
            if not all(resource.get('origin',{}).get(k) for k in ['threadId','turnId','itemId']):
                resource.update(origin=asset['origin'],deliveredAt=asset['deliveredAt'])
            if card['id'] not in changed:changed.append(card['id'])
        coverage={'worktreePath':str(checkout),'cardIds':list(dict.fromkeys(changed)),'commits':args.get('commits',[])}
        if coverage_mode=='complete':
            coverage['thread']={'id':thread['id'],'reviewedUntil':scope['reviewedUntil'],'updated_at':scope['updated_at']}
        receipts=record.setdefault('dailyReceipts',{})
        receipts[scope['scopeId']]={'digest':digest,'cardIds':changed}
        while len(receipts)>32:receipts.pop(next(iter(receipts)))
        saved=records.save(project,record,records.revision(path),allow_external=True,coverage=coverage,_lock_held=True)
    return {'saved':True,'replayed':False,'revision':saved['revision'],'cardIds':changed,
            'resourceIds':resource_ids,'threadCoveredUntil':scope['updated_at'] if coverage_mode=='complete' else current}
