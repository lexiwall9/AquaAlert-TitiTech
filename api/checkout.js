const planEnv={
  academic:{monthly:"CHECKOUT_ACADEMICO_MENSUAL_URL",annual:"CHECKOUT_ACADEMICO_ANUAL_URL"},
  institutional:{monthly:"CHECKOUT_INSTITUCIONAL_MENSUAL_URL",annual:"CHECKOUT_INSTITUCIONAL_ANUAL_URL"},
  regional:{monthly:"CHECKOUT_REGIONAL_MENSUAL_URL",annual:"CHECKOUT_REGIONAL_ANUAL_URL"}
};

module.exports=async function checkout(req,res){
  res.setHeader("Content-Type","application/json; charset=utf-8");
  res.setHeader("Cache-Control","no-store");
  if(req.method!=="POST"){
    res.setHeader("Allow","POST");
    res.statusCode=405;
    return res.end(JSON.stringify({message:"Método no permitido."}));
  }
  let body=req.body;
  if(typeof body==="string"){
    try{body=JSON.parse(body);}catch{body={};}
  }
  const envName=planEnv[body?.plan]?.[body?.period];
  if(!envName){
    res.statusCode=400;
    return res.end(JSON.stringify({message:"Selecciona un plan y una modalidad válidos."}));
  }
  const checkoutUrl=process.env[envName];
  if(!checkoutUrl){
    res.statusCode=503;
    return res.end(JSON.stringify({message:"El pago en línea aún no está habilitado. Configura el enlace seguro de este plan en Vercel para activar las compras."}));
  }
  try{
    const parsed=new URL(checkoutUrl);
    if(parsed.protocol!=="https:"||parsed.username||parsed.password)throw new Error("Invalid checkout URL");
    res.statusCode=200;
    return res.end(JSON.stringify({url:parsed.href}));
  }catch{
    res.statusCode=503;
    return res.end(JSON.stringify({message:"El enlace de pago configurado no es válido o no usa HTTPS."}));
  }
};
