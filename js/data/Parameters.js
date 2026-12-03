export const PARAMETERS=[
  {key:"ph",field:"ph",label:"pH",unit:"unidad"},
  {key:"oxygen",field:"oxygen",label:"Oxígeno disuelto (DO₂)",unit:"mg/L"},
  {key:"temp",field:"temp",label:"Temperatura",unit:"°C"},
  {key:"conductivity",field:"conductivity",label:"Conductividad eléctrica",unit:"µS/cm"},
  {key:"tds",field:"tds",label:"Sólidos totales disueltos",unit:"mg/L"},
  {key:"salinity",field:"salinity",label:"Salinidad",unit:"%"},
  {key:"turbidity",field:"turbidity",label:"Turbiedad",unit:"NTU"},
  {key:"oxygenSaturation",field:"oxygenSaturation",label:"Oxígeno saturado",unit:"%"},
  {key:"dbo",field:"dbo",label:"DBO5",unit:"mg/L"},
  {key:"cod",field:"cod",label:"DQO",unit:"mg/L"},
  {key:"phosphorus",field:"phosphorus",label:"Fosfatos",unit:"mg/L"},
  {key:"nitrate",field:"nitrate",label:"Nitratos",unit:"mg/L"},
  {key:"nitrite",field:"nitrite",label:"Nitritos",unit:"mg/L"},
  {key:"sulfate",field:"sulfate",label:"Sulfatos",unit:"mg/L"},
  {key:"lead",field:"lead",label:"Plomo",unit:"mg/L"},
  {key:"cadmium",field:"cadmium",label:"Cadmio",unit:"mg/L"},
  {key:"copper",field:"copper",label:"Cobre",unit:"mg/L"},
  {key:"iron",field:"iron",label:"Hierro",unit:"mg/L"},
  {key:"nickel",field:"nickel",label:"Níquel",unit:"mg/L"},
  {key:"chromium",field:"chromium",label:"Cromo",unit:"mg/L"},
  {key:"coliformValue",field:"coliformValue",label:"Coliformes termotolerantes",unit:"NMP/100 mL"},
  {key:"co2",field:"co2",label:"CO₂",unit:"mg/L",unavailable:"El informe no publica CO₂ por separado para las 29 estaciones del II Crucero."},
  {key:"carbonates",field:"carbonates",label:"Carbonatos",unit:"mg/L",unavailable:"No hay valores de carbonatos por estación en esta tabla ANA."},
  {key:"alkalinity",field:"alkalinity",label:"Alcalinidad total (como CaCO₃)",unit:"mg/L",unavailable:"La alcalinidad aparece en resúmenes limnológicos por zona, no como medición de cada una de las 29 estaciones."}
];
export const MEASURED_PARAMETERS=PARAMETERS.filter(item=>!item.unavailable);
export const PARAMETER_DEFINITIONS=Object.fromEntries(MEASURED_PARAMETERS.map(item=>[item.field,item]));
