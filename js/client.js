import { AquaModel } from "./models/AquaModel.js";
import { StatisticsView, getChartData } from "./views/StatisticsView.js";
import { downloadBarChartPng, downloadStatisticsCsv } from "./StatisticsExport.js";

const model=new AquaModel();
const view=new StatisticsView();
const root=document.querySelector("#client-root");
await model.initializeHistoricalData();

function render(){
  root.innerHTML=`<header class="client-header"><a class="client-brand" href="client.html"><span class="brand-mark">≋</span><span><b>AquaAlert <em>TITICACA</em></b><small>Portal de consulta para clientes</small></span></a><span class="client-access">Solo lectura · Fuente ANA0003029</span></header><main class="client-main">${view.render(model,{client:true})}</main><footer class="client-footer">AquaAlert Titicaca · Consulta de mediciones históricas publicadas por la ANA.</footer><div id="client-toast" class="client-toast" role="status" aria-live="polite"></div>`;
}

root.addEventListener("change",event=>{
  if(event.target.matches('[data-action="stats-parameter"]')){model.state.selectedStatsParameter=event.target.value;render();}
});
root.addEventListener("click",event=>{
  const target=event.target.closest("[data-action]");if(!target)return;
  const {parameter,values}=getChartData(model);
  if(target.dataset.action==="export-chart"){
    const svg=root.querySelector("#stats-chart");if(!svg||!parameter)return;
    downloadBarChartPng(svg,`aquaalert-${parameter.key}-29-estaciones.png`);notify("Preparando la gráfica PNG.");
  }
  if(target.dataset.action==="export-chart-csv"&&parameter){downloadStatisticsCsv(values,parameter,`aquaalert-${parameter.key}-29-estaciones.csv`);notify("Datos exportados en CSV.");}
});
function notify(message){const toast=root.querySelector("#client-toast");toast.textContent=message;toast.classList.add("show");window.setTimeout(()=>toast.classList.remove("show"),2400);}
render();
