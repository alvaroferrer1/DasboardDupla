// Recorrido real de Casa: turnos con puntos, recompensa, receta, menú semanal, compra desde el menú y a mano, deshacer.
// Cada ancho usa sus propios nombres (sufijo = ancho) porque los anchos comparten la misma base de datos.
(async()=>{const w=ms=>new Promise(r=>setTimeout(r,ms)),f=[];await w(700);
const until=async(fn,ms=12000)=>{const t=Date.now();while(Date.now()-t<ms){try{if(fn())return true;}catch{}await w(120);}return false;};
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)],X=innerWidth,has=(el,t)=>(el?.textContent||'').includes(t);
const mine=()=>$$('.cp-list .cp-row').filter(r=>has(r,String(X)));
const go=async v=>{if(innerWidth<851){$('[data-action="toggle-menu"]')?.click();await w(250);}$('.sidebar [data-nav="'+v+'"]').click();};
const sub=async v=>{$(`[data-cs="sub"][data-v="${v}"]`).click();await w(400);};
await go('couple');await until(()=>$('[data-action="cp-tab"][data-v="casa"]'));$('[data-action="cp-tab"][data-v="casa"]').click();
if(!await until(()=>$('.cs-nav')&&$('#cp-form')))f.push('Casa sin subapartados o sin las tareas de siempre');
// Recetas: crear y editar.
const receta='Pasta al pesto '+X,card=()=>$$('.cs-recipe').find(c=>has(c,receta));
await sub('recetas');await until(()=>$('#cs-recipe'));const R=$('#cs-recipe');R.querySelector('[name=title]').value=receta;R.querySelector('[name=ingredients]').value=`200 g de pasta${X}\nAlbahaca${X}\nPiñones${X}`;R.querySelector('[name=minutes]').value='20';R.requestSubmit();
if(!await until(()=>card()))f.push('receta no aparece');
card().querySelector('[data-cs="recipe-edit"]').click();await until(()=>$('#cs-recipe').dataset.id);$('#cs-recipe [name=tags]').value='rápida, verde';$('#cs-recipe').requestSubmit();
if(!await until(()=>has(card()?.querySelector('.cs-tags'),'rápida')))f.push('editar receta no guarda etiquetas');
// Menú: receta en la comida del lunes, quién cocina, texto libre y compra desde el menú.
await sub('menu');await until(()=>$('[data-cs-menu]'));const inp=$$('[data-cs-menu]')[0];inp.value=receta;inp.dispatchEvent(new Event('change',{bubbles:true}));
if(!await until(()=>$('.cs-slot.on .cs-tag')))f.push('menú no enlaza la receta');
const ck=$('.cs-slot.on select');ck.value=ck.options[1].value;ck.dispatchEvent(new Event('change',{bubbles:true}));await w(600);
const C1=await fetch('/api/casa').then(r=>r.json());if(!C1.menu.some(m=>m.cook))f.push('quién cocina no se guarda');
const in2=$$('[data-cs-menu]')[3];in2.value='Cena fuera';in2.dispatchEvent(new Event('change',{bubbles:true}));await until(()=>$$('.cs-slot.on').length>=2);
$('[data-cs="menu-shop"]').click();if(!await until(()=>/Añadidas 3/.test($('#toast')?.textContent||'')))f.push('compra desde el menú: '+$('#toast')?.textContent);
// Compra: a mano con un repetido, origen de la receta y marcar comprado.
await sub('compra');if(!await until(()=>$('#cs-shop'))){console.error('CASA: '+[...f,'sin la vista Compra: '+$('.cp-head h2')?.textContent+' / '+$('#toast')?.textContent].join(' | '));return;}
$('#cs-shop [name=title]').value=`leche${X}, pan${X}, albahaca${X}`;$('#cs-shop').requestSubmit();
if(!await until(()=>/1 ya estaban/.test($('#toast')?.textContent||'')))f.push('no avisa de repetidos: '+$('#toast')?.textContent);
if(!await until(()=>mine().length===5))f.push('filas compra: '+mine().length);
if(!has(document.body,'Del menú · '+receta))f.push('no dice de qué receta viene');
const ndone=()=>+(($('.cp-done summary')?.textContent||'').match(/\d+/)?.[0]||0),d0=ndone();
mine()[0].querySelector('[data-cs="shop-done"]').click();if(!await until(()=>ndone()===d0+1))f.push('marcar comprado');
// Turnos: tarea que se turna, puntos, reparto, recompensa, canje y deshacer.
const tarea='Fregar '+X,fila=()=>$$('.cs-chore').find(c=>has(c,tarea));
await sub('turnos');await until(()=>$('#cs-chore'));const T=$('#cs-chore');T.querySelector('[name=title]').value=tarea;T.querySelector('[name=points]').value='3';T.requestSubmit();
if(!await until(()=>fila()))f.push('tarea con turno no aparece');
const quien=fila()?.querySelector('small strong')?.textContent;fila().querySelector('.trip-check').click();
if(!await until(()=>fila()&&fila().querySelector('small strong')?.textContent!==quien))f.push('el turno no pasa al otro');
if(!/%/.test($('.cs-fair')?.textContent||''))f.push('reparto: '+$('.cs-fair')?.textContent);
const premio='Elegir la peli '+X,claim=()=>$$('.cs-reward').find(c=>has(c,premio))?.querySelector('[data-cs="claim"]'),pts=()=>$('.cs-rewards .mini-label')?.textContent;
const RW=$('#cs-reward');RW.querySelector('[name=title]').value=premio;RW.querySelector('[name=cost]').value='3';RW.requestSubmit();
if(!await until(()=>claim()&&!claim().disabled))f.push('recompensa no canjeable con 3 puntos');
const antes=pts();window.confirm=()=>true;claim().click();if(!await until(()=>has($('.cs-log'),'canjeó «'+premio)))f.push('canje no queda en el historial');
$$('[data-cs="log-del"]')[0].click();if(!await until(()=>pts()===antes))f.push('deshacer canje no devuelve puntos: '+antes+' → '+pts());
if(f.length)console.error('CASA: '+f.join(' | '));
})()
