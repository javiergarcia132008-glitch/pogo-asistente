// Servicio de avisos push (Cloudflare Worker, carpeta worker/). Vacío = avisos desactivados en la app.
export const PUSH_API = 'https://pogo-avisos.pogo-avisos.workers.dev';
// Clave pública VAPID (pública por diseño; la privada solo está en Cloudflare).
export const VAPID_PUBLIC = 'BJ9Ygw-eS87dRA-MYq1innZwvLX9I6SMouStBDPZGDKio-6kXPPL-U-zA44WlQmEgVRuDnFbi8FAYsbobk9pJTM';
