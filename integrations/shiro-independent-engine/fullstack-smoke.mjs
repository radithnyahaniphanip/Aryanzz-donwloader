// Trusted, self-contained full-stack fixture. Never execute AI-generated code here.
import {DatabaseSync} from 'node:sqlite';
import {createServer} from 'node:http';
import assert from 'node:assert/strict';
const db=new DatabaseSync(':memory:');
db.exec('CREATE TABLE tasks(id INTEGER PRIMARY KEY, title TEXT NOT NULL, done INTEGER NOT NULL DEFAULT 0)');
const list=db.prepare('SELECT id,title,done FROM tasks ORDER BY id');
const insert=db.prepare('INSERT INTO tasks(title) VALUES (?)');
const update=db.prepare('UPDATE tasks SET done=? WHERE id=?');
const remove=db.prepare('DELETE FROM tasks WHERE id=?');
const json=(res,status,value)=>{res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(value));};
async function body(req){let text='';for await(const chunk of req){text+=chunk;if(text.length>4096)throw Error('too large');}return JSON.parse(text);}
const server=createServer(async(req,res)=>{
 try{
  if(req.url==='/api/tasks'&&req.method==='GET')return json(res,200,list.all());
  if(req.url==='/api/tasks'&&req.method==='POST'){
   const {title}=await body(req);if(typeof title!=='string'||!title.trim()||title.length>100)return json(res,400,{error:'invalid title'});
   return json(res,201,{id:Number(insert.run(title.trim()).lastInsertRowid)});
  }
  const id=/^\/api\/tasks\/([1-9]\d{0,8})$/.exec(req.url||'');
  if(id&&req.method==='PATCH'){
   const {done}=await body(req);if(typeof done!=='boolean')return json(res,400,{error:'invalid done'});
   return json(res,update.run(Number(done),Number(id[1])).changes?200:404,{done});
  }
  if(id&&req.method==='DELETE')return json(res,remove.run(Number(id[1])).changes?200:404,{});
  return json(res,404,{error:'not found'});
 }catch{return json(res,400,{error:'invalid request'});}
});
try{
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
 const base='http://127.0.0.1:'+server.address().port;
 const call=(path,method='GET',payload)=>fetch(base+path,{method,headers:{'Content-Type':'application/json'},body:payload===undefined?undefined:JSON.stringify(payload),signal:AbortSignal.timeout(4000)});
 assert.deepEqual(await (await call('/api/tasks')).json(),[]);
 const add=await call('/api/tasks','POST',{title:"Belajar SQL ' aman"});assert.equal(add.status,201);const {id}=await add.json();
 assert.equal((await call('/api/tasks/'+id,'PATCH',{done:true})).status,200);
 assert.deepEqual(await (await call('/api/tasks')).json(),[{id,title:"Belajar SQL ' aman",done:1}]);
 assert.equal((await call('/api/tasks','POST',{title:''})).status,400);
 assert.equal((await call('/api/tasks/'+id,'PATCH',{done:'yes'})).status,400);
 assert.equal((await call('/api/tasks/'+id,'DELETE')).status,200);
 assert.equal((await call('/api/tasks/'+id,'DELETE')).status,404);
 assert.deepEqual(await (await call('/api/tasks')).json(),[]);
 console.log('PASS: HTTP, SQLite create/read/update/delete, invalid input, missing row');
}finally{server.closeAllConnections();await new Promise(resolve=>server.close(resolve));db.close();}
