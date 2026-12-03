export function sourceDate(value){
  if(!value)return null;
  const text=String(value);
  const local=/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(text);
  return new Date(/^\d{4}-\d{2}-\d{2}$/.test(text)?`${text}T12:00:00-05:00`:local?`${text}-05:00`:text);
}
export function formatSourceDate(value){
  const date=sourceDate(value);
  if(!date||Number.isNaN(date.getTime()))return 'Sin fecha publicada';
  return date.toLocaleString('es-PE',{dateStyle:'medium',...(/^\d{4}-\d{2}-\d{2}$/.test(value)?{}:{timeStyle:'short'}),timeZone:'America/Lima'});
}
export function formatLiveNumber(value,digits=1){
  return typeof value==='number'&&Number.isFinite(value)?value.toLocaleString('es-PE',{maximumFractionDigits:digits}):'—';
}
