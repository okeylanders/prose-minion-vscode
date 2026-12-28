const vscode=require('vscode'),fs=require('fs'),path=require('path');
const SRC=process.env.PROBE_AUDIO;
function html(w,media){const n='abc123';return `<!DOCTYPE html><html><head><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src ${w.cspSource} 'unsafe-inline'; script-src ${w.cspSource} 'nonce-${n}'; img-src ${w.cspSource} data:;${media?` media-src ${media};`:''}"></head><body><h3 id=h>probe</h3><button id=go>Play</button><audio id=a></audio><pre id=o></pre><script nonce="${n}">
const v=acquireVsCodeApi(),o=document.getElementById('o');window.R={};const born=Date.now();
const log=(k,x)=>{R[k]=x;o.textContent+=k+': '+JSON.stringify(x)+'\\n';v.postMessage({k,x})};
document.addEventListener('securitypolicyviolation',e=>log('csp-'+(e.blockedURI||'').slice(0,20),e.effectiveDirective));
async function probe(name,src){const a=new Audio();document.body.append(a);const t0=performance.now();const r={};
 await new Promise(res=>{a.onloadedmetadata=()=>{r.meta=Math.round(performance.now()-t0);r.dur=a.duration;res()};a.onerror=()=>{r.err=a.error&&(a.error.code+' '+a.error.message);res()};setTimeout(()=>{r.timeout=true;res()},9000);a.src=src;});
 if(r.dur){a.muted=false;r.seekable=a.seekable.length?[a.seekable.start(0),a.seekable.end(0)]:[];await new Promise(res=>{a.onseeked=()=>{r.seekedTo=a.currentTime;res()};setTimeout(res,4000);a.currentTime=300;});
 try{await a.play();await new Promise(s=>setTimeout(s,700));r.playedTo=a.currentTime;r.paused=a.paused;}catch(e){r.play=e.name+': '+e.message} a.pause();} log(name,r);return r;}
window.keep=null;
document.getElementById('go').onclick=async e=>{const a=document.getElementById('a');const go=k=>a.play().then(()=>log(k,'played'),x=>log(k,x.name));a.src=window.U;log('click trusted',e.isTrusted);await go('on click');a.pause();
 const b=document.createElement('audio');b.src=window.U;setTimeout(()=>b.play().then(()=>log('a new player, 8 s after the click','played'),x=>log('a new player, 8 s after the click',x.name)),8000);};
window.addEventListener('message',async e=>{const m=e.data;if(m.t==='uris'){window.U=m.list[0][1];for(const [k,u] of m.list)await probe('uri '+k,u);v.postMessage({t:'want'});}
 if(m.t==='bytes'){log('bytes type '+m.k,[Object.prototype.toString.call(m.b),m.b.byteLength,Date.now()-m.at+'ms']);await probe('blob '+m.k,URL.createObjectURL(new Blob([m.b],{type:m.mime})));
  if(m.data)await probe('data '+m.k,'data:'+m.mime+';base64,'+m.data);log('done',true);}});
log('caps',Object.fromEntries(['audio/mpeg','audio/wav','audio/ogg; codecs=opus','audio/flac','audio/aac','audio/mp4; codecs="mp4a.40.2"'].map(t=>[t,new Audio().canPlayType(t)])));log('ua',navigator.userAgent.match(/Chrome\\/[0-9.]+/)[0]);log('auto',{born,state:v.getState()||null});v.setState({seen:born});v.postMessage({t:'ready'});
</script></body></html>`}
exports.activate=async c=>{const g=c.globalStorageUri,out=vscode.Uri.joinPath(g,'audio');await vscode.workspace.fs.createDirectory(out);
 for(const f of ['ten.mp3','ten.wav','ten.ogg','ten.flac'])await vscode.workspace.fs.writeFile(vscode.Uri.joinPath(out,f),fs.readFileSync(path.join(SRC,f)));
 const proj=c.storageUri&&vscode.Uri.joinPath(c.storageUri,'audio');if(proj){await vscode.workspace.fs.createDirectory(proj);await vscode.workspace.fs.writeFile(vscode.Uri.joinPath(proj,'ten.mp3'),fs.readFileSync(path.join(SRC,'ten.mp3')));}
 const L=path.join(SRC,'log.jsonl');const rec=(w,m)=>fs.appendFileSync(L,JSON.stringify({w,...m})+'\n');
 rec('host',{storage:!!c.storageUri,storageScheme:c.storageUri&&c.storageUri.scheme,globalScheme:g.scheme,g:g.toString(),remote:vscode.env.remoteName||null,ver:vscode.version,ui:vscode.env.uiKind});
 const wire=(name,w,media,roots)=>{w.options={enableScripts:true,localResourceRoots:roots};w.onDidReceiveMessage(m=>{rec(name,m);
   if(m.t==='ready')w.postMessage({t:'uris',list:['ten.mp3','ten.wav','ten.ogg','ten.flac'].map(f=>[f,w.asWebviewUri(vscode.Uri.joinPath(out,f)).toString()]).concat(proj?[['project storage mp3',w.asWebviewUri(vscode.Uri.joinPath(proj,'ten.mp3')).toString()]]:[])});
   if(m.t==='want'){const b=new Uint8Array(fs.readFileSync(path.join(SRC,'ten.mp3')));w.postMessage({t:'bytes',k:'mp3',mime:'audio/mpeg',b,at:Date.now(),data:Buffer.from(b).toString('base64')});}});
  w.html=html(w,media);};
 c.subscriptions.push(vscode.window.registerWebviewViewProvider('probe.view',{resolveWebviewView(v){wire('view',v.webview,v.webview.cspSource+' blob: data:',[c.extensionUri,out].concat(proj||[]));v.onDidChangeVisibility(()=>rec('view',{vis:v.visible}))}},{webviewOptions:{retainContextWhenHidden:true}}));
 c.subscriptions.push(vscode.commands.registerCommand('probe.open',()=>{for(const [n,media,roots] of [['panel-today',null,[c.extensionUri]],['panel-new','SELF',[c.extensionUri,out]],['panel-noroot','SELF',[c.extensionUri]]]){const p=vscode.window.createWebviewPanel('probe',n,vscode.ViewColumn.Active,{enableScripts:true,retainContextWhenHidden:true});p.onDidChangeViewState(()=>rec(n,{vis:p.visible,col:p.viewColumn}));wire(n,p.webview,media&&(p.webview.cspSource+' blob: data:'),roots);}}));
};
