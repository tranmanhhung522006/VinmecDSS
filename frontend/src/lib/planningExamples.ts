/** Fictional, editable teaching examples; not Viet Duc staffing or clinical data. */
export const DEMO_SPECIALTIES=[
 {name:'General Surgery',label:'General Surgery — general surgical care',routine:120,urgent:12,doctors:12,rooms:6,reserve:2,routineMinutes:15,urgentMinutes:25,reference:6},
 {name:'Orthopedics',label:'Orthopedics — bone and joint care',routine:100,urgent:12,doctors:10,rooms:5,reserve:2,routineMinutes:15,urgentMinutes:25,reference:5},
 {name:'Neurosurgery',label:'Neurosurgery — brain and spine care',routine:60,urgent:8,doctors:9,rooms:4,reserve:2,routineMinutes:20,urgentMinutes:30,reference:4}
] as const;
export function demoDaily(specialty:string){
 const s=DEMO_SPECIALTIES.find(x=>x.name===specialty)??DEMO_SPECIALTIES[0];
 return {timeModel:true as const,mode:'daily' as const,specialty:s.name,routineMinutes:s.routineMinutes,urgentMinutes:s.urgentMinutes,urgentMultiplier:s.urgentMinutes/s.routineMinutes,availableDoctors:s.doctors,qualifiedDoctors:s.doctors,reserveDoctors:s.reserve,currentDoctors:s.reference,rooms:s.rooms,utilization:90,extraDoctorCost:900000,windows:[{routine:s.routine,urgent:s.urgent,maxDoctors:100,rooms:s.rooms,unavailableDoctors:0,reserveUnavailable:0,reserveRequired:1}]};
}
