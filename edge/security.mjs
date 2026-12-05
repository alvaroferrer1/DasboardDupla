// Cabeceras de seguridad comunes (Cloudflare y servidor de reserva).
export const security = {
 'X-Content-Type-Options':'nosniff',
 'Referrer-Policy':'same-origin',
 'X-Frame-Options':'DENY',
 'Permissions-Policy':'camera=(self), microphone=(self), geolocation=()',
 'Strict-Transport-Security':'max-age=15552000',
 'Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'"
};
// /private/* (foto, cuaderno) solo sale por la API con sesión. Se decodifica y normaliza la ruta
// (%70rivate, //private, \private, mayúsculas, ..) antes de comparar; si no se puede leer, se bloquea.
export function rutaPrivada(pathname){
 let p=String(pathname||'/');
 try{for(let i=0;i<5;i++){const d=decodeURIComponent(p).replace(/\\/g,'/').replace(/\/{2,}/g,'/');const n=new URL(d.startsWith('/')?d:'/'+d,'https://x').pathname;if(n===p)break;p=n;}}catch{return true;}
 p=p.toLowerCase().replace(/\/{2,}/g,'/');
 return p==='/private'||p.startsWith('/private/');
}
