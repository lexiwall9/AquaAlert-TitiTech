function saveBlob(blob,filename){
  const url=URL.createObjectURL(blob);
  const link=document.createElement("a");
  link.href=url;link.download=filename;link.click();
  window.setTimeout(()=>URL.revokeObjectURL(url),1500);
}

export function downloadBarChartPng(svg,filename){
  const copy=svg.cloneNode(true);
  const box=svg.viewBox.baseVal;
  const scale=2;
  copy.setAttribute("xmlns","http://www.w3.org/2000/svg");
  copy.setAttribute("width",box.width);copy.setAttribute("height",box.height);
  const blob=new Blob([new XMLSerializer().serializeToString(copy)],{type:"image/svg+xml;charset=utf-8"});
  const url=URL.createObjectURL(blob);
  const image=new Image();
  image.onload=()=>{
    const canvas=document.createElement("canvas");canvas.width=box.width*scale;canvas.height=box.height*scale;
    const context=canvas.getContext("2d");context.fillStyle="#ffffff";context.fillRect(0,0,canvas.width,canvas.height);context.drawImage(image,0,0,canvas.width,canvas.height);
    canvas.toBlob(result=>{if(result)saveBlob(result,filename);URL.revokeObjectURL(url);},"image/png");
  };
  image.onerror=()=>{saveBlob(blob,filename.replace(/\.png$/i,".svg"));URL.revokeObjectURL(url);};
  image.src=url;
}

export function downloadStatisticsCsv(rows,parameter,filename){
  const quote=value=>{const text=value===null||value===undefined?"":String(value);return /[";\r\n]/.test(text)?`"${text.replaceAll('"','""')}"`:text;};
  const lines=[["estacion","ubicacion","parametro","valor","unidad","campaña","periodo","estado"],...rows.map(({station,value})=>[station.code,station.name,parameter.label,Number.isFinite(value)?value:"",parameter.unit,station.campaign,station.period,Number.isFinite(value)?"Disponible":"Sin dato"])];
  saveBlob(new Blob(["\ufeff"+lines.map(row=>row.map(quote).join(";")).join("\r\n")],{type:"text/csv;charset=utf-8"}),filename);
}
