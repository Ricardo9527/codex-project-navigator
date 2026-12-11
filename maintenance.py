"""Recoverable ownership for project maintenance launches and native tasks."""
from session_files import session_path, open_session
from contextlib import contextmanager
from file_lock import lock_exclusive
import json
import time
import uuid
from pathlib import Path
import project_records as records


@contextmanager
def jobs_file(hub):
    path=hub.data_dir/'maintenance.json'
    with hub.lock,(hub.data_dir/'.maintenance.lock').open('a') as lock:
        lock_exclusive(lock)
        jobs=json.loads(path.read_text()) if path.exists() else {}
        before=json.dumps(jobs,sort_keys=True)
        yield jobs
        if json.dumps(jobs,sort_keys=True)!=before:
            temp=path.with_suffix('.tmp');temp.write_text(json.dumps(jobs,ensure_ascii=False,indent=2));temp.replace(path)


def native_state(hub, thread_id):
    with hub.codex() as db:row=db.execute('SELECT rollout_path FROM threads WHERE id=?',(thread_id,)).fetchone()
    if not row:return 'missing'
    path=session_path(row['rollout_path'])
    if not path.is_file():return 'unknown'
    # Lifecycle events are read-only and contain the native turn's actual end state.
    state='unknown'
    with open_session(path) as stream:
        for line in stream:
            if not line.endswith('\n'):break
            event=json.loads(line);payload=event.get('payload',{})
            if event.get('type')!='event_msg':continue
            kind=payload.get('type')
            if kind=='task_started':state='running'
            elif kind in {'task_complete','task_completed'}:state='finished'
            elif kind in {'turn_aborted','task_aborted','turn_cancelled'}:state='interrupted'
    return state


def launched_thread(hub, project_id, job):
    with hub.codex() as db:
        rows=db.execute('SELECT id,cwd,project_id,rollout_path FROM threads WHERE updated_at>=? ORDER BY updated_at DESC',(job['startedAt']-1,)).fetchall()
    for row in rows:
        if hub.owner(row['cwd'],row['project_id'])!=project_id:continue
        path=session_path(row['rollout_path'])
        if path.is_file() and job['jobId'] in hub.messages(path):return row['id']
    return None


def reconcile(hub, project, job):
    if not job:return None
    if job.get('state')=='pending' and job.get('threadId') and time.time()-job['startedAt']>60:
        if native_state(hub,job['threadId'])=='running':job['state']='running'
        else:job.update(state='interrupted',reason='上次维护发送未完成，可继续整理。')
    if job.get('state') in {'pending','cancelled'} and not job.get('threadId'):
        found=launched_thread(hub,project['id'],job)
        if found:
            job.update(threadId=found,state='running')
            job['threadIds']=sorted(set(job.get('threadIds',[]))|{found})
        elif job['state']=='pending' and time.time()-job['startedAt']>60:
            job.update(state='interrupted',reason='上次维护未成功启动，可继续整理。')
    if job.get('state')=='running' and job.get('threadId'):
        state=records.checkpoint_state(hub.data_dir,project) or {}
        if job.get('batchId') and state.get('lastScope')==job['batchId']:
            job.update(state='completed',finishedAt=int(time.time()))
        else:
            native=native_state(hub,job['threadId'])
            if native in {'finished','interrupted','missing'}:
                job.update(state='interrupted',reason='上次任务已结束，整理清单尚未完成；点击更新继续。')
    return job


def status(hub, project):
    with jobs_file(hub) as jobs:return reconcile(hub,project,jobs.get(project['id']))


def management_thread(hub, project, previous=None, *, bind=None):
    """Keep one project-owned management conversation across maintenance batches."""
    records.ensure(project)
    path=records.record_path(project)
    revision=records.revision(path)
    record=json.loads(path.read_text())
    identity=record.get('maintenanceThreadId')
    candidates=[bind] if bind else ([identity] if identity else
        [*([] if not previous or not previous.get('threadId') else [previous['threadId']]),
         *reversed((previous or {}).get('threadIds',[]))])
    for candidate in candidates:
        try:thread=hub.thread(candidate)
        except ValueError:
            if bind:raise
            continue
        if hub.owner(thread['cwd'],thread['project_id'])!=project['id']:
            if bind or identity:raise ValueError('管理对话不属于当前项目。')
            continue
        if thread['archived']:
            if bind:raise ValueError('管理对话必须属于当前项目且未归档。')
            continue
        if candidate!=identity:
            record['maintenanceThreadId']=candidate
            records.save(project,record,revision)
        return candidate
    return None


def update(hub, project, action, args):
    with jobs_file(hub) as jobs:
        job=jobs.get(project['id'])
        if not job or job['jobId']!=args['jobId']:raise ValueError('维护任务已变化，请重新读取。')
        if action=='markMaintenance':
            thread=hub.thread(args['threadId'])
            if hub.owner(thread['cwd'],thread['project_id'])!=project['id']:raise ValueError('维护对话不属于项目。')
            management_thread(hub,project,bind=thread['id'])
            job.update(threadId=thread['id'],state='running')
            job['threadIds']=sorted(set(job.get('threadIds',[]))|{thread['id']})
        elif action=='cancelMaintenanceLaunch':
            reconcile(hub,project,job)
            if job['state']=='pending':job.update(state='cancelled',reason='启动已取消，可重新更新。')
        else:
            state=args.get('state','completed')
            if state not in {'completed','failed'}:raise ValueError('无效的维护结束状态。')
            checkpoint=records.checkpoint_state(hub.data_dir,project) or {}
            if state=='completed' and job.get('batchId') and checkpoint.get('lastScope')!=job['batchId']:
                if not args.get('completedBatchId') or args['completedBatchId']!=checkpoint.get('lastScope'):
                    raise ValueError('本次整理清单尚未完成，不能标记完成。')
                original=records.read_batch(hub.data_dir,job['batchId'])
                record=json.loads(records.record_path(project).read_text())
                if (original['projectId']!=project['id'] or original['head']!=checkpoint.get('commit')
                    or any(checkpoint.get('worktrees',{}).get(t['path'])!=original.get('worktreeState',{}).get(t['path']) for t in original.get('worktrees',[]))
                    or checkpoint['updatedAt']<job['startedAt']
                    or any(record.get('reviewedThreads',{}).get(t['id'],0)<t['updated_at'] for t in original['pendingThreads'])
                    or not set(original['workingTree'])<=set(checkpoint.get('working',{}))
                    or not {k for k,v in original['changedResources'].items() if v is not False}<=set(checkpoint.get('resources',{}))):
                    raise ValueError('替代检查点未覆盖原整理范围，不能标记完成。')
                job.update(originalBatchId=job['batchId'],batchId=args['completedBatchId'])
            job.update(state=state,finishedAt=int(time.time()))
            if state=='failed' and args.get('reason'):job['reason']=args['reason']
            elif state=='completed':job.pop('reason',None)
    return {'saved':True}


def begin(hub, project):
    with jobs_file(hub) as jobs:
        previous=reconcile(hub,project,jobs.get(project['id'])) or {}
        if previous.get('state') in {'pending','running'}:
            if previous.get('threadId'):return {'existingThreadId':previous['threadId']}
            raise ValueError('项目维护正在启动，请稍候。')
        thread_id=management_thread(hub,project,previous)
        batch=hub.prepare_record_batch(project)
        if batch.get('noChanges'):return batch
        context=records.export_context(project)
        job_id=str(uuid.uuid4())
        jobs[project['id']]={'jobId':job_id,'batchId':batch['batchId'],'state':'pending','threadIds':previous.get('threadIds',[]),'startedAt':int(time.time())}
        if thread_id:jobs[project['id']]['threadId']=thread_id
    root=Path(__file__).resolve().parent
    # The full scope remains on disk; the prompt points to it instead of embedding an unbounded JSON list.
    scope_path=hub.data_dir/'review-batches'/(batch['batchId']+'.json')
    mode='首次整理' if batch['initialReview'] else '更新项目记录'
    context.update(project=project,jobId=job_id,maintenanceContextWindows=context_windows(),prompt=f'''请为这个项目{mode}。先读 {root}/skills/project-records/SKILL.md。
用户明确要求精简维护、减少耗时：只补实际缺口，已处理内容不重读，卡片用短句分行；详细过程看原对话，必要核对完成后立即收尾。
本次完整待整理清单：{scope_path}。用 python3 "{root}/scripts/libraryctl.py" reviewScope --project {project['id']} --json '{{"batchId":"{batch['batchId']}"}}' 分页读取；分段只用于阅读和保存，不作为结束理由。持续完成本次未整理范围，保留人工修改，使用清单给出的对话时间登记实际已读位置。
本次只补清单中的实际缺口。已有准确卡片、成果与来源不改写、不扩写；已覆盖正文不重读。当前上下文已完整覆盖的内容只获取 scopeOnly 边界，缺背景时才读取未覆盖正文。文件只核对归属、版本及入口，不开展业务审校。
完成后按 Skill 用本次 batchId、head 与保存后的 revision 调用 checkpoint。deliveryGaps 是成果入口缺口；补齐或记录具体处理结论后再提交检查点。首次建立基线、或新建/更换管理对话后，调用 automationPlan；needsCreate 或 needsUpdate 时，用返回的完整参数调用原生 automation_update 并 linkAutomation，使每周唤醒绑定当前固定管理对话，保留暂停状态。
全部完成后调用 finishMaintenance --project {project['id']} --json '{{"jobId":"{job_id}"}}'。整理线程保留，由用户手动归档。真实阻塞则保存进度，说明剩余事项并以 state=failed 结束，保留线程。维护会话不是业务卡片。''')
    context['reuseThreadId']=thread_id
    return context


def context_windows():
    """Use advertised model limits only for the dedicated maintenance composer."""
    path=Path.home()/'.codex/models_cache.json'
    if not path.exists():return {}
    models=json.loads(path.read_text())['models']
    return {m['slug']:{'model_context_window':m['max_context_window'],
                       'model_auto_compact_token_limit':int(m['max_context_window']*min(.90,m.get('effective_context_window_percent',95)/100))}
            for m in models if m.get('max_context_window',0)>m.get('context_window',0)}


def scheduled(hub, project, thread_id):
    hub.register_scheduled_maintenance(project['id'],thread_id)
    with jobs_file(hub) as jobs:
        previous=reconcile(hub,project,jobs.get(project['id'])) or {}
        target=management_thread(hub,project,previous)
        if target and target!=thread_id:
            return {'existingThreadId':target,'managementThreadRequired':True}
        management_thread(hub,project,bind=thread_id)
        if previous.get('state') in {'pending','running'}:
            if previous.get('threadId')==thread_id:
                return records.read_batch(hub.data_dir,previous['batchId'])
            return {'existingThreadId':previous.get('threadId'),'alreadyRunning':True}
        batch=hub.prepare_record_batch(project)
        if batch.get('noChanges'):return batch
        jobs[project['id']]={'jobId':str(uuid.uuid4()),'batchId':batch['batchId'],'state':'running','threadId':thread_id,
                            'threadIds':sorted(set(previous.get('threadIds',[]))|{thread_id}),'startedAt':int(time.time())}
    return batch
