// Casa: recetas, menú semanal, lista de la compra (también desde el menú) y tareas de casa con turnos, puntos y recompensas.
export const CASA_TABLES=['home_recipes','home_menu','home_shop','home_chores','home_chore_logs','home_rewards','home_penalties','home_amends'];
// Castigos: una tarea del tablero con fecha y responsable que sigue sin hacer MARGEN días después resta puntos según su gravedad (prioridad).
export const MARGEN=2,GRAVEDAD={low:3,normal:5,high:10,urgent:20};
// Solo desde que existen los castigos: las tareas que ya estaban vencidas antes no se castigan de golpe.
export const CASTIGOS_DESDE='2026-11-30';
const AMENDS=[['Preparar una sorpresa',10],['Cocinar tú la próxima vez',5],['Comprarle algo que le haga ilusión (algo caro)',20],['Fregar toda una semana',8],['Organizar una cita',15]];
const DIA=86400000,MEALS=['comida','cena'];
const hoy=(t=Date.now())=>new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Madrid',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(t));
const mas=(day,n)=>new Date(Date.parse(day+'T12:00:00Z')+n*DIA).toISOString().slice(0,10);
export const lunes=day=>{const d=new Date(day+'T12:00:00Z');return mas(day,-((d.getUTCDay()+6)%7));};
export const norm=t=>String(t||'').toLocaleLowerCase('es').normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/^[\s\-•*·\d.,/]+(?:g|gr|kg|ml|l|ud|uds|unidades?)?\s+(?:de\s+)?/,'').replace(/\s+/g,' ').trim();

export function createCasa(d){
 const {all,get,run,now,uid,respond,fail,readBody,logFree}=d;
 const txt=(v,max,campo,req=true)=>{const s=String(v??'').trim();if(req&&!s)fail(400,`Escribe ${campo}.`);if(s.length>max)fail(400,`Máximo ${max} caracteres.`);return s;};
 const int=(v,min,max,def)=>{const n=Math.round(Number(v));return Number.isFinite(n)?Math.min(max,Math.max(min,n)):def;};
 const dia=v=>{const s=String(v||'');if(!/^\d{4}-\d{2}-\d{2}$/.test(s)||Number.isNaN(Date.parse(s+'T12:00:00Z')))fail(400,'Fecha no válida.');return s;};
 const enlace=v=>{const s=txt(v,500,'el enlace',false);if(s&&!/^https?:\/\//i.test(s))fail(400,'El enlace tiene que empezar por https://');return s;};
 const usuarios=()=>all('SELECT id,name FROM users ORDER BY created_at');
 const persona=v=>{if(v===null||v===undefined||v==='')return null;if(!usuarios().some(x=>x.id===v))fail(400,'Persona no válida.');return v;};
 const otro=id=>usuarios().find(x=>x.id!==id)?.id||id;
 const saldo=id=>get('SELECT COALESCE(SUM(points),0) AS n FROM home_chore_logs WHERE user_id=?',id).n;
 function castigar(){const t=hoy(),limite=mas(t,-MARGEN),users=usuarios();let n=0;
  for(const k of all("SELECT b.id,b.title,b.priority,b.due_date,b.assignee FROM board_tasks b WHERE b.status<>'done' AND b.due_date IS NOT NULL AND b.assignee IS NOT NULL AND b.due_date<=? AND (b.due_date>=? OR b.created_at>=?) AND NOT EXISTS(SELECT 1 FROM home_penalties p WHERE p.task_id=b.id)",limite,CASTIGOS_DESDE,CASTIGOS_DESDE)){
   const pts=GRAVEDAD[k.priority]||5,who=users.find(x=>x.id===k.assignee);if(!who)continue;
   run('INSERT INTO home_penalties(id,task_id,user_id,task_title,priority,points,due_date,day,created_at) VALUES(?,?,?,?,?,?,?,?,?)',uid(),k.id,who.id,k.title.slice(0,200),k.priority,pts,k.due_date,t,now());
   run('INSERT INTO home_chore_logs(id,chore_id,user_id,day,points,note,created_by,created_at) VALUES(?,?,?,?,?,?,?,?)',uid(),null,who.id,t,-pts,('Retraso: '+k.title).slice(0,200),who.id,now());
   logFree(who,'couple','se le pasó una tarea (castigo)',`${k.title} · −${pts} puntos`);n++;}
  return n;}
 function semillas(u){if(!get('SELECT 1 FROM home_amends LIMIT 1'))for(const [title,points] of AMENDS)run('INSERT INTO home_amends(id,title,points,created_by,created_at) VALUES(?,?,?,?,?)',uid(),title,points,u?.id||null,now());}
 function estado(week,u){
  castigar();semillas(u);
  const w=lunes(week||hoy()),fin=mas(w,6),t=hoy(),users=usuarios(),mes=mas(t,-29);
  const logs=all('SELECT l.*,c.title AS chore FROM home_chore_logs l LEFT JOIN home_chores c ON c.id=l.chore_id ORDER BY l.created_at DESC LIMIT 400');
  const sum=(id,f)=>logs.filter(l=>l.user_id===id&&f(l)).reduce((n,l)=>n+l.points,0);
  const people=users.map(x=>({id:x.id,name:x.name,balance:sum(x.id,()=>true),week:sum(x.id,l=>l.points>0&&l.day>=lunes(t)),month:sum(x.id,l=>l.points>0&&l.day>=mes)}));
  const total=people.reduce((n,p)=>n+p.month,0);people.forEach(p=>p.share=total?Math.round(p.month/total*100):0);
  return {week:w,days:Array.from({length:7},(_,i)=>mas(w,i)),today:t,meals:MEALS,
   menu:all('SELECT m.*,r.title AS recipe FROM home_menu m LEFT JOIN home_recipes r ON r.id=m.recipe_id WHERE m.day BETWEEN ? AND ? ORDER BY m.day',w,fin),
   recipes:all('SELECT r.*,us.name AS author,(SELECT COUNT(*) FROM home_menu m WHERE m.recipe_id=r.id) AS used FROM home_recipes r LEFT JOIN users us ON us.id=r.created_by ORDER BY r.title COLLATE NOCASE'),
   shop:all('SELECT s.*,us.name AS author FROM home_shop s LEFT JOIN users us ON us.id=s.created_by ORDER BY s.done,s.created_at DESC LIMIT 300'),
   chores:all('SELECT c.*,us.name AS assignee_name FROM home_chores c LEFT JOIN users us ON us.id=c.assignee WHERE c.archived=0 ORDER BY c.next_due,c.title'),
   logs:logs.slice(0,30).map(l=>({...l,name:users.find(x=>x.id===l.user_id)?.name||''})),
   rewards:all('SELECT * FROM home_rewards ORDER BY cost,title'),people,margin:MARGEN,gravity:GRAVEDAD,
   amends:all('SELECT * FROM home_amends ORDER BY points,title'),
   penalties:all('SELECT p.*,us.name FROM home_penalties p LEFT JOIN users us ON us.id=p.user_id ORDER BY p.created_at DESC LIMIT 30')};
 }
 const choreNext=c=>{const last=get('SELECT day FROM home_chore_logs WHERE chore_id=? ORDER BY day DESC,created_at DESC LIMIT 1',c.id);return last?mas(last.day,c.every_days):hoy();};
 function addShop(u,title,qty,source,recipe){const n=norm(title);if(!n)return false;if(all('SELECT title FROM home_shop WHERE done=0').some(s=>norm(s.title)===n))return false;
  run('INSERT INTO home_shop(id,title,qty,done,source,recipe_id,created_by,created_at) VALUES(?,?,?,?,?,?,?,?)',uid(),title.slice(0,160),String(qty||'').slice(0,40),0,source,recipe||null,u.id,now());return true;}

 async function route(req,res,url,u){
  const path=url.pathname;if(!path.startsWith('/api/casa'))return false;const m=req.method;let x;
  if(path==='/api/casa'&&m==='GET'){respond(res,200,estado(url.searchParams.get('week')?dia(url.searchParams.get('week')):null,u));return true;}
  // Recetas
  if(path==='/api/casa/recipes'&&m==='POST'||(x=path.match(/^\/api\/casa\/recipes\/([\w-]{1,64})$/))&&m==='PUT'){const b=await readBody(req),t=now();
   const v=[txt(b.title,160,'el nombre de la receta'),txt(b.ingredients,4000,'los ingredientes',false),txt(b.steps,8000,'los pasos',false),int(b.minutes,0,1440,0),int(b.servings,1,50,2),txt(b.tags,200,'las etiquetas',false),enlace(b.url)];
   if(x){if(!get('SELECT id FROM home_recipes WHERE id=?',x[1]))fail(404,'Receta no encontrada.');run('UPDATE home_recipes SET title=?,ingredients=?,steps=?,minutes=?,servings=?,tags=?,url=?,updated_at=? WHERE id=?',...v,t,x[1]);}
   else{run('INSERT INTO home_recipes(id,title,ingredients,steps,minutes,servings,tags,url,created_by,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)',uid(),...v,u.id,t,t);logFree(u,'couple','añadió una receta',v[0]);}
   respond(res,x?200:201,estado(b.week,u));return true;}
  if((x=path.match(/^\/api\/casa\/recipes\/([\w-]{1,64})$/))&&m==='DELETE'){run('UPDATE home_menu SET text=COALESCE(NULLIF(text,\'\'),(SELECT title FROM home_recipes WHERE id=?)),recipe_id=NULL WHERE recipe_id=?',x[1],x[1]);run('DELETE FROM home_recipes WHERE id=?',x[1]);respond(res,200,estado(url.searchParams.get('week'),u));return true;}
  // Menú semanal: un hueco por día y comida (receta o texto libre, y quién cocina).
  if(path==='/api/casa/menu'&&m==='PUT'){const b=await readBody(req),day=dia(b.day),meal=MEALS.includes(b.meal)?b.meal:fail(400,'Comida no válida.'),rid=b.recipe_id||null,text=txt(b.text,160,'el plato',false),cook=persona(b.cook);
   if(rid&&!get('SELECT id FROM home_recipes WHERE id=?',rid))fail(404,'Receta no encontrada.');
   if(!rid&&!text)run('DELETE FROM home_menu WHERE day=? AND meal=?',day,meal);
   else run('INSERT INTO home_menu(id,day,meal,recipe_id,text,cook,created_by,created_at) VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(day,meal) DO UPDATE SET recipe_id=excluded.recipe_id,text=excluded.text,cook=excluded.cook',uid(),day,meal,rid,rid?'':text,cook,u.id,now());
   respond(res,200,estado(day,u));return true;}
  if(path==='/api/casa/menu/copy'&&m==='POST'){const b=await readBody(req),w=lunes(dia(b.week)),prev=all('SELECT * FROM home_menu WHERE day BETWEEN ? AND ?',mas(w,-7),mas(w,-1));let n=0;
   for(const s of prev){const day=mas(s.day,7);if(get('SELECT id FROM home_menu WHERE day=? AND meal=?',day,s.meal))continue;run('INSERT INTO home_menu(id,day,meal,recipe_id,text,cook,created_by,created_at) VALUES(?,?,?,?,?,?,?,?)',uid(),day,s.meal,s.recipe_id,s.text,s.cook,u.id,now());n++;}
   respond(res,200,{...estado(w,u),copied:n});return true;}
  if(path==='/api/casa/menu/shop'&&m==='POST'){const b=await readBody(req),w=lunes(dia(b.week)),rows=all('SELECT r.id,r.title,r.ingredients FROM home_menu m JOIN home_recipes r ON r.id=m.recipe_id WHERE m.day BETWEEN ? AND ?',w,mas(w,6));let n=0;
   for(const r of rows)for(const line of String(r.ingredients||'').split(/\r?\n/).map(s=>s.replace(/^[\s\-•*·]+/,'').trim()).filter(Boolean))if(addShop(u,line,'','menu',r.id))n++;
   if(n)logFree(u,'couple','preparó la compra desde el menú',`${n} ${n===1?'cosa':'cosas'}`);respond(res,200,{...estado(w,u),added:n,from:rows.length});return true;}
  // Lista de la compra
  if(path==='/api/casa/shop'&&m==='POST'){const b=await readBody(req),items=String(txt(b.title,2000,'qué hay que comprar')).split(/\r?\n|,(?![^(]*\))/).map(s=>s.trim()).filter(Boolean).slice(0,60);let n=0;
   for(const it of items)if(addShop(u,txt(it,160,'el producto'),txt(b.qty,40,'la cantidad',false),'manual',null))n++;
   respond(res,201,{...estado(b.week,u),added:n,repeated:items.length-n});return true;}
  if((x=path.match(/^\/api\/casa\/shop\/([\w-]{1,64})$/))&&m==='PATCH'){const b=await readBody(req),done=b.done?1:0;run('UPDATE home_shop SET done=?,done_at=?,done_by=? WHERE id=?',done,done?now():null,done?u.id:null,x[1]);respond(res,200,estado(b.week,u));return true;}
  if((x=path.match(/^\/api\/casa\/shop\/([\w-]{1,64})$/))&&m==='DELETE'){run('DELETE FROM home_shop WHERE id=?',x[1]);respond(res,200,estado(url.searchParams.get('week'),u));return true;}
  if(path==='/api/casa/shop/clear'&&m==='POST'){const b=await readBody(req);run('DELETE FROM home_shop WHERE done=1');respond(res,200,estado(b.week,u));return true;}
  // Tareas de casa con turnos y puntos
  if(path==='/api/casa/chores'&&m==='POST'||(x=path.match(/^\/api\/casa\/chores\/([\w-]{1,64})$/))&&m==='PUT'){const b=await readBody(req),mode=['rotate','fixed','anyone'].includes(b.mode)?b.mode:'rotate',assignee=mode==='anyone'?null:persona(b.assignee)||u.id;
   const v=[txt(b.title,120,'la tarea'),int(b.every_days,1,365,7),int(b.points,1,10,1),mode,assignee];
   if(x){const c=get('SELECT * FROM home_chores WHERE id=? AND archived=0',x[1]);if(!c)fail(404,'Tarea no encontrada.');run('UPDATE home_chores SET title=?,every_days=?,points=?,mode=?,assignee=? WHERE id=?',...v,x[1]);run('UPDATE home_chores SET next_due=? WHERE id=?',choreNext({...c,every_days:v[1]}),x[1]);}
   else{run('INSERT INTO home_chores(id,title,every_days,points,mode,assignee,next_due,archived,created_by,created_at) VALUES(?,?,?,?,?,?,?,?,?,?)',uid(),...v,b.next_due?dia(b.next_due):hoy(),0,u.id,now());logFree(u,'couple','añadió una tarea de casa',v[0]);}
   respond(res,x?200:201,estado(b.week,u));return true;}
  if((x=path.match(/^\/api\/casa\/chores\/([\w-]{1,64})$/))&&m==='DELETE'){run('UPDATE home_chores SET archived=1 WHERE id=?',x[1]);respond(res,200,estado(url.searchParams.get('week'),u));return true;}
  if((x=path.match(/^\/api\/casa\/chores\/([\w-]{1,64})\/done$/))&&m==='POST'){const b=await readBody(req),c=get('SELECT * FROM home_chores WHERE id=? AND archived=0',x[1]);if(!c)fail(404,'Tarea no encontrada.');
   const who=persona(b.user_id)||u.id,day=hoy();run('INSERT INTO home_chore_logs(id,chore_id,user_id,day,points,note,created_by,created_at) VALUES(?,?,?,?,?,?,?,?)',uid(),c.id,who,day,c.points,'',u.id,now());
   run('UPDATE home_chores SET next_due=?,assignee=? WHERE id=?',mas(day,c.every_days),c.mode==='rotate'?otro(who):c.assignee,c.id);
   logFree(u,'couple',who===u.id?'hizo una tarea de casa':'apuntó una tarea de casa del otro',`${c.title} · +${c.points}`);respond(res,200,estado(b.week,u));return true;}
  if((x=path.match(/^\/api\/casa\/logs\/([\w-]{1,64})$/))&&m==='DELETE'){const l=get('SELECT * FROM home_chore_logs WHERE id=?',x[1]);if(!l)fail(404,'No encontrado.');if(l.created_by!==u.id)fail(403,'Solo quien lo apuntó puede deshacerlo.');
   run('DELETE FROM home_chore_logs WHERE id=?',l.id);const c=l.chore_id&&get('SELECT * FROM home_chores WHERE id=?',l.chore_id);if(c){run('UPDATE home_chores SET next_due=?,assignee=? WHERE id=?',choreNext(c),c.mode==='rotate'?l.user_id:c.assignee,c.id);}
   respond(res,200,estado(url.searchParams.get('week'),u));return true;}
  // Recompensas: se canjean con los puntos ganados (el canje queda en el historial con puntos en negativo).
  if(path==='/api/casa/rewards'&&m==='POST'){const b=await readBody(req);run('INSERT INTO home_rewards(id,title,cost,created_by,created_at) VALUES(?,?,?,?,?)',uid(),txt(b.title,120,'la recompensa'),int(b.cost,1,500,10),u.id,now());respond(res,201,estado(b.week,u));return true;}
  if((x=path.match(/^\/api\/casa\/rewards\/([\w-]{1,64})$/))&&m==='DELETE'){run('DELETE FROM home_rewards WHERE id=?',x[1]);respond(res,200,estado(url.searchParams.get('week'),u));return true;}
  if((x=path.match(/^\/api\/casa\/rewards\/([\w-]{1,64})\/claim$/))&&m==='POST'){const b=await readBody(req),r=get('SELECT * FROM home_rewards WHERE id=?',x[1]);if(!r)fail(404,'Recompensa no encontrada.');
   const bal=get('SELECT COALESCE(SUM(points),0) AS n FROM home_chore_logs WHERE user_id=?',u.id).n;if(bal<r.cost)fail(400,`Te faltan ${r.cost-bal} puntos para «${r.title}».`);
   run('INSERT INTO home_chore_logs(id,chore_id,user_id,day,points,note,created_by,created_at) VALUES(?,?,?,?,?,?,?,?)',uid(),null,u.id,hoy(),-r.cost,r.title,u.id,now());
   logFree(u,'couple','canjeó una recompensa',`${r.title} · −${r.cost}`);respond(res,200,estado(b.week,u));return true;}
  // Compensaciones para quitar puntos negativos: las confirma SIEMPRE el otro (nadie se borra su propio castigo).
  if(path==='/api/casa/amends'&&m==='POST'){const b=await readBody(req);run('INSERT INTO home_amends(id,title,points,created_by,created_at) VALUES(?,?,?,?,?)',uid(),txt(b.title,120,'la compensación'),int(b.points,1,100,5),u.id,now());respond(res,201,estado(b.week,u));return true;}
  if((x=path.match(/^\/api\/casa\/amends\/([\w-]{1,64})$/))&&m==='DELETE'){run('DELETE FROM home_amends WHERE id=?',x[1]);respond(res,200,estado(url.searchParams.get('week'),u));return true;}
  if((x=path.match(/^\/api\/casa\/amends\/([\w-]{1,64})\/done$/))&&m==='POST'){const b=await readBody(req),a=get('SELECT * FROM home_amends WHERE id=?',x[1]);if(!a)fail(404,'Compensación no encontrada.');
   const who=persona(b.user_id)||fail(400,'Di quién lo ha cumplido.');if(who===u.id)fail(403,'Lo tiene que confirmar la otra persona.');const s=saldo(who);if(s>=0)fail(400,'No tiene puntos negativos que quitar.');
   const pts=Math.min(a.points,-s);run('INSERT INTO home_chore_logs(id,chore_id,user_id,day,points,note,created_by,created_at) VALUES(?,?,?,?,?,?,?,?)',uid(),null,who,hoy(),pts,('Compensó: '+a.title).slice(0,200),u.id,now());
   logFree(u,'couple','confirmó una compensación',`${a.title} · +${pts}`);respond(res,200,estado(b.week,u));return true;}
  fail(404,'Ruta no encontrada');
 }
 return {route,estado,castigar};
}
