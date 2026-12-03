const plans={
  academic:{name:"Académico",monthly:49,annual:490,onboarding:50},
  institutional:{name:"Institucional",monthly:99,annual:990,onboarding:100},
  regional:{name:"Regional",monthly:199,annual:1990,onboarding:200}
};
const dialog=document.querySelector("#checkout-dialog");
const planName=document.querySelector("#dialog-plan-name");
const checkoutPrice=document.querySelector("#checkout-price");
const checkoutOnboarding=document.querySelector("#checkout-onboarding");
const checkoutStatus=document.querySelector("#checkout-status");
let selectedPlan="academic";

function billingPeriod(){return document.querySelector('input[name="billing-period"]:checked')?.value||"monthly";}
function updateCheckout(){
  const plan=plans[selectedPlan];
  const annual=billingPeriod()==="annual";
  checkoutPrice.textContent=`S/ ${(annual?plan.annual:plan.monthly).toLocaleString("es-PE")}${annual?" / año":" / mes"}`;
  checkoutOnboarding.textContent=`+ S/ ${plan.onboarding} de incorporación única`;
  checkoutStatus.textContent="Al continuar, se abrirá el medio de pago configurado para este plan.";
}

document.addEventListener("click",async event=>{
  const trigger=event.target.closest('[data-action="choose-plan"]');
  if(trigger){
    selectedPlan=trigger.dataset.plan;
    const plan=plans[selectedPlan];
    if(!plan)return;
    planName.textContent=plan.name;
    document.querySelector('input[name="billing-period"][value="monthly"]').checked=true;
    updateCheckout();
    dialog.showModal();
    return;
  }
  if(event.target.closest("#checkout-button")){
    const button=document.querySelector("#checkout-button");
    button.disabled=true;
    checkoutStatus.textContent="Revisando el medio de pago…";
    try{
      const response=await fetch("/api/checkout",{signal:AbortSignal.timeout(15000),method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({plan:selectedPlan,period:billingPeriod()})});
      const result=await response.json();
      if(!response.ok||!result.url)throw new Error(result.message||"El pago en línea aún no está configurado para este plan.");
      const paymentUrl=new URL(result.url);
      if(paymentUrl.protocol!=="https:")throw new Error("El enlace de pago no es seguro.");
      window.location.assign(paymentUrl.href);
    }catch(error){checkoutStatus.textContent=error.message||"No se pudo abrir el medio de pago. Inténtalo más tarde.";}
    finally{button.disabled=false;}
  }
});
document.querySelectorAll('input[name="billing-period"]').forEach(input=>input.addEventListener("change",updateCheckout));
dialog.addEventListener("click",event=>{if(event.target===dialog)dialog.close();});
