// The DSS engine accepts whole minutes per visit. Nominal rates refer to
// an eight-hour doctor-day at 100% utilization, never to mixed visits.
export const nominalVisits=(minutes:number)=>Number.isInteger(minutes)&&minutes>=1&&minutes<=240?Math.floor(480/minutes):NaN;
export function minutesFromNominalVisits(visits:number):number{
 if(!Number.isInteger(visits)||visits<2||visits>480)return NaN;
 const faster=Math.floor(480/visits);
 // Prefer an exact whole-visit match when one exists; otherwise round
 // conservatively so the engine never exceeds the requested nominal rate.
 return nominalVisits(faster)===visits?faster:Math.ceil(480/visits);
}
export function effectiveVisits(minutes:number,utilization:number,windowMinutes=480):number{
 return Number.isInteger(minutes)&&minutes>=1&&minutes<=240&&Number.isInteger(utilization)&&utilization>=50&&utilization<=100
 ?Math.floor(Math.floor(windowMinutes*utilization/100)/minutes):NaN;
}
