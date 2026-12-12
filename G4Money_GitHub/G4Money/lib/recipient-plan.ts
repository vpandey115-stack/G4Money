export type RecipientPlan={name:string;targetCents:number;reserveCents:number;version:number};
function money(value:unknown,zero=false){if(typeof value!=='string'||!/^\d{1,7}(\.\d{1,2})?$/.test(value.trim()))throw Error('Use a USD amount with at most two decimal places.');const [whole,fraction='']=value.trim().split('.'),cents=Number(whole)*100+Number(fraction.padEnd(2,'0'));if(cents>(1000000*100)||cents<(zero?0:100))throw Error('Use a target from $1 to $1,000,000 and a cash preference from $0 to $1,000,000.');return cents;}
export function planInput(value:any){if(typeof value?.name!=='string'||!value.name.trim()||value.name.trim().length>60)throw Error('Name your goal using up to 60 characters.');return {name:value.name.trim(),targetCents:money(value.target),reserveCents:money(value.reserve,true)};}
export function decisionImpact(cash:number,allocation:number,reserve=0){if(![cash,allocation,reserve].every(v=>Number.isSafeInteger(v)&&v>=0))throw Error('Invalid decision amounts.');if(!Number.isSafeInteger(cash+allocation))throw Error('Invalid decision amounts.');return {approveCash:cash,declineCash:cash+allocation,belowPreference:cash<reserve,shortfall:Math.max(0,reserve-cash),lossExample:Math.round(allocation*.2),valueAfterLoss:allocation-Math.round(allocation*.2)};}

export function allocationScenario(allocation:number,lossPercent:number){
 if(!Number.isSafeInteger(allocation)||allocation<0||!Number.isSafeInteger(lossPercent)||lossPercent<0||lossPercent>100)throw Error('Invalid loss scenario.');
 const lossCents=Math.floor(allocation/100)*lossPercent+Math.round((allocation%100)*lossPercent/100);
 return {lossCents,valueCents:allocation-lossCents};
}
