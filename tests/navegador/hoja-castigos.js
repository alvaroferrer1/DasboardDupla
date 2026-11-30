// Recorrido real: Hoja de Finanzas (añadir, editar celda, tarjetas al día, bajar y subir Excel) y castigos por tareas (aviso, puntos, compensación del otro).
(async()=>{const w=ms=>new Promise(r=>setTimeout(r,ms)),f=[];await w(700);
const until=async(fn,ms=12000)=>{const t=Date.now();while(Date.now()-t<ms){try{if(fn())return true;}catch{}await w(120);}return false;};
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)],X=innerWidth,has=(el,t)=>(el?.textContent||'').includes(t);
const js=(u,b,m='POST')=>fetch(u,{method:m,headers:{'Content-Type':'application/json'},body:JSON.stringify(b)}).then(r=>r.json());
const go=async v=>{if(innerWidth<851){$('[data-action="toggle-menu"]')?.click();await w(250);}$('.sidebar [data-nav="'+v+'"]').click();};
const me=(await fetch('/api/me').then(r=>r.json())).user,dash=await fetch('/api/dashboard').then(r=>r.json()),otro=dash.users.find(u=>u.id!==me.id);
// --- Hoja
await go('finance');await until(()=>$('[data-action="fin-tab"][data-v="sheet"]'));$('[data-action="fin-tab"][data-v="sheet"]').click();
if(!await until(()=>$('#sh-new')))f.push('sin hoja');
const concepto='Cena hoja '+X,fila=()=>$$('.sh-table tbody tr').find(r=>r.querySelector('[data-sh="title"]')?.value===concepto);
const N=$('#sh-new');N.querySelector('[name=title]').value=concepto;N.querySelector('[name=amount]').value='40';N.querySelector('[name=paid_by]').value=me.id;N.querySelector('[name=split]').value='half';N.requestSubmit();
if(!await until(()=>fila()))f.push('fila nueva no aparece');
const parte=()=>fetch('/api/finance?period=month').then(r=>r.json()).then(d=>d.people.find(p=>p.id===otro.id).share);
const guardado=async()=>{await until(()=>/Guardado/.test($('#toast')?.textContent||'')&&!$$('.sh-table [data-sh]').some(i=>i.disabled));await w(300);$('#toast').textContent='';};
await w(500);const d0=await parte();
const imp=fila().querySelector('[data-sh="amount"]');imp.value='100';imp.dispatchEvent(new Event('change',{bubbles:true}));
await guardado();if(fila()?.querySelector('[data-sh="amount"]').value!=='100')f.push('editar importe no se guarda');
const d1=await parte();if(Math.abs((d1-d0)-30)>0.01)f.push(`su parte de los gastos no sube 30 € al editar: ${d0} → ${d1}`);
const sp=fila().querySelector('[data-sh="split"]');sp.value='payer';sp.dispatchEvent(new Event('change',{bubbles:true}));await guardado();
if(Math.abs((await parte())-d0+20)>0.01)f.push('reparto «solo quien paga» no quita la parte del otro');
// gasto de viaje editable desde la hoja
const vi=$$('.sh-table tbody tr').find(r=>r.querySelector('.sh-tag.trip'));if(!vi)f.push('no salen los gastos de viajes');
else{const t0=vi.querySelector('[data-sh="title"]').value,k=vi.dataset.row,i=vi.querySelector('[data-sh="title"]');i.value=t0+' (editado '+X+')';i.dispatchEvent(new Event('change',{bubbles:true}));
 await guardado();const sv=(await fetch('/api/finance/sheet').then(r=>r.json())).rows.find(r=>'exp:'+r.id===k);if(sv?.title!==t0+' (editado '+X+')')f.push('no edita el gasto del viaje: '+sv?.title);}
// subir Excel: una fila nueva y otra repetida
const xl=xlsx=>new File([xlsx],'hoja.xlsx');
const blob=await new Promise(ok=>{const orig=URL.createObjectURL;URL.createObjectURL=b=>{ok(b);URL.createObjectURL=orig;return orig(b);};$('[data-sha="export"]').click();});
if(!(blob&&blob.size>200))f.push('no se baja el Excel');
const inp=$('[data-sh-file]'),dt=new DataTransfer();dt.items.add(xl(blob));inp.files=dt.files;inp.dispatchEvent(new Event('change',{bubbles:true}));
if(!await until(()=>/ya estaban/.test($('#toast')?.textContent||'')))f.push('subir el mismo Excel no detecta repetidos: '+$('#toast')?.textContent);
if(/[1-9]\d* filas? nuevas?/.test($('#toast')?.textContent||''))f.push('subir el mismo Excel duplica: '+$('#toast')?.textContent);
// --- Castigos
const dia=n=>new Date(Date.now()+n*864e5).toISOString().slice(0,10);
await js('/api/board',{title:'Vuelo '+X,priority:'urgent',assignee:me.id,due_date:dia(-3)});
await js('/api/board',{title:'Llamar '+X,priority:'low',assignee:me.id,due_date:dia(-1)});
await go('board');if(!await until(()=>$$('.bd-pen').length))f.push('sin avisos de castigo en Tareas');
const pens=$$('.bd-pen').map(x=>x.textContent);if(!pens.some(t=>/Castigo −20/.test(t)))f.push('falta castigo urgente: '+pens.join('|'));if(!pens.some(t=>/Castigo en 1 día · −3/.test(t)))f.push('falta aviso de margen: '+pens.join('|'));
await go('couple');await until(()=>$('[data-action="cp-tab"][data-v="casa"]'));$('[data-action="cp-tab"][data-v="casa"]').click();await until(()=>$('[data-cs="sub"][data-v="turnos"]'));$('[data-cs="sub"][data-v="turnos"]').click();
if(!await until(()=>has($('.cs-pen'),'Vuelo '+X)))f.push('el castigo no sale en Casa');
if(!/−\d+ puntos|está en -\d+/.test($('.cs-pen')?.textContent||''))f.push('no dice que está en negativo: '+$('.cs-pen')?.textContent.slice(0,200));
if($('[data-cs="amend"]'))f.push('uno mismo ve el botón de quitarse su castigo');
if(!$$('.cs-rewards .cs-reward').length)f.push('no hay compensaciones');
if(f.length)console.error('HOJA-CASTIGOS: '+f.join(' | '));
})()
