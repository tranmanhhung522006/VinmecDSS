import {Controller,Get,Post,Body,BadRequestException,ServiceUnavailableException} from '@nestjs/common';
import {Database} from '../../infrastructure/database';
import {questionLanguage,localCommand,validateSource,executeCopilot,fallbackCopilot} from '../../ai.copilot';
import {hasPotentialPatientIdentifiers} from '../../ai.workflow';
import {ForecastDto,ScenarioDto,CapacityLabDto,ShiftAllocationDto} from '../../contracts/dto';
import {parseDate} from '../../shared/request-context';
import {compareAlternatives,computeDemand,forecastByWeekdayWithEvidence} from '../../dss.engine';
import {optimizePriority} from '../../priority.engine';
import {analyzePriority} from '../../priority.time.engine';
import {optimizeCapacity} from '../../planning.engine';
import {optimizeShiftAllocation} from '../../shift.engine';
import {analyzeDecisionRobustness} from '../../robustness.engine';
import {rollingForecastBacktest} from '../../forecast.metrics';
import {compareForecastModels} from '../../forecast.comparison';
import {getModelCatalog} from '../../models/model.catalog';
import {listVisitHistory} from '../visits/visit-history.service';

@Controller('public')
export class PublicController {
  constructor(private db: Database) {}
  private async department(){const d=await this.db.department.findFirst();if(!d)throw new ServiceUnavailableException('Database not initialized');return d;}
  @Post('copilot') copilot(@Body() raw:unknown){
    const b=raw as {source?:unknown;question?:unknown};
    if(!b||typeof b.question!=='string'||b.question.trim().length<4||b.question.length>600)throw new BadRequestException('Invalid question');
    const lang=questionLanguage(b.question),vi=lang==='vi';
    if(hasPotentialPatientIdentifiers(b.question))throw new BadRequestException('Do not enter patient identifiers.');
    try{
      const source=validateSource(b.source),command=localCommand(b.question);
      const c=command??(source.kind==='custom'||/\b(if|suppose|set|increase|decrease|change|compare)\b|nếu|giả sử|tăng|giảm/i.test(b.question)?{action:'clarify' as const}:{action:'explain' as const});
      const result=executeCopilot(source,c);
      return {answer:fallbackCopilot(result,lang),language:lang,source:'RULE_BASED_FALLBACK',next:result.next,summary:result.summary,comparison:result.comparison,reason:'PUBLIC_PREVIEW'};
    }catch(e){
      return {answer:vi?'Chưa thể tính với thông số này. Nhập đầy đủ giả định hoặc đăng nhập để phân tích bằng AI.':'Unable to calculate. Specify complete assumptions or sign in for AI interpretation.',language:lang,source:'RULE_BASED_FALLBACK',next:null,summary:null,comparison:[],reason:'INVALID_INPUT'};
    }
  }
  @Post('priority-plan') priorityPlan(@Body() input:unknown){try{return optimizePriority(input);}catch(e){throw new BadRequestException(e instanceof Error?e.message:'Invalid planning input');}}
  @Post('priority-analysis') priorityAnalysis(@Body() input:unknown){try{return analyzePriority(input);}catch(e){throw new BadRequestException(e instanceof Error?e.message:'Invalid priority analysis');}}
  @Get('model-catalog') modelCatalog(){return getModelCatalog();}
  @Get('visit-history') visitHistory(){return listVisitHistory(this.db);}
  @Get('summary') async summary(){
    const d=await this.department();
    const records=await this.db.visitAggregate.findMany({where:{departmentId:d.id},orderBy:{day:'asc'}});
    const values=new Map<string,number>();
    for(const v of records){const day=v.day.toISOString().slice(0,10);values.set(day,(values.get(day)||0)+v.visits);}
    const daily=Array.from(values,([day,visits])=>({day,visits})).slice(-14);
    const latestRecordedVisits=daily.at(-1)?.visits??0;
    return {department:{name:d.name,activeDoctors:d.activeDoctors,availableDoctors:d.availableDoctors,rooms:d.rooms,visitsPerDoctor:d.visitsPerDoctor,extraDoctorCost:d.extraDoctorCost},latestRecordedVisits,
      capacity:d.activeDoctors*d.visitsPerDoctor,utilizationPercent:Math.round(latestRecordedVisits/(d.activeDoctors*d.visitsPerDoctor)*1000)/10,daily,
      disclaimer:'Synthetic demonstration data. Not actual Viet Duc operations.'};
  }
  @Get('forecast-quality') async forecastQuality(){
    const d=await this.department();
    const records=await this.db.visitAggregate.findMany({where:{departmentId:d.id},orderBy:{day:'asc'}});
    const byDate=new Map<string,{day:Date;visits:number}>();
    for(const record of records){
      const key=record.day.toISOString().slice(0,10);
      const current=byDate.get(key);
      byDate.set(key,{day:record.day,visits:(current?.visits??0)+record.visits});
    }
    return {...rollingForecastBacktest([...byDate.values()]),synthetic:true};
  }
  @Post('forecast') async forecast(@Body() input:ForecastDto){
    const d=await this.department(),targetDay=parseDate(input.targetDay);
    const records=await this.db.visitAggregate.findMany({where:{departmentId:d.id,day:{lt:targetDay}}});
    const aggregate=new Map<string,{day:Date,visits:number}>();
    for(const v of records){const key=v.day.toISOString().slice(0,10);const old=aggregate.get(key);aggregate.set(key,{day:v.day,visits:(old?.visits??0)+v.visits});}
    try {return {...forecastByWeekdayWithEvidence(targetDay,Array.from(aggregate.values())),targetDay:input.targetDay,synthetic:true};}
    catch {throw new BadRequestException('No historical data before selected date');}
  }
  @Post('forecast-comparison') async forecastComparison(@Body() input:ForecastDto){
    const d=await this.department(),targetDay=parseDate(input.targetDay);
    const records=await this.db.visitAggregate.findMany({where:{departmentId:d.id,day:{lt:targetDay}},orderBy:{day:'asc'}});
    const aggregate=new Map<string,{day:Date;visits:number}>();
    for(const record of records){
      const key=record.day.toISOString().slice(0,10);
      const previous=aggregate.get(key);
      aggregate.set(key,{day:record.day,visits:(previous?.visits??0)+record.visits});
    }
    try{return compareForecastModels([...aggregate.values()],targetDay);}
    catch(e){throw new BadRequestException(e instanceof Error?e.message:'Forecast comparison could not be computed');}
  }
  @Post('evaluate') async evaluate(@Body() input:ScenarioDto){
    const d=await this.department();parseDate(input.targetDay);
    const demand=computeDemand(input.baselineDemand,input.growthPercent);
    const assumptions={currentDoctors:input.currentDoctors??d.activeDoctors,availableDoctors:input.availableDoctors??d.availableDoctors,rooms:input.rooms??d.rooms,visitsPerDoctor:input.visitsPerDoctor??d.visitsPerDoctor,extraDoctorCost:input.extraDoctorCost??d.extraDoctorCost};
    if(assumptions.currentDoctors>assumptions.availableDoctors||assumptions.currentDoctors>assumptions.rooms)throw new BadRequestException('Current staffing must not exceed available doctors or rooms.');
    const result=compareAlternatives(demand,assumptions);
    return {id:'public-preview',title:input.title,targetDay:input.targetDay,baselineDemand:input.baselineDemand,growthPercent:input.growthPercent,demand,assumptions,alternatives:result.alternatives,
      recommendation:{recommended:result.recommended,criteria:result.criteria},decision:null,createdAt:new Date().toISOString(),synthetic:true,persisted:false};
  }
  @Post('capacity-lab') async capacityLab(@Body() input:CapacityLabDto){
    const d=await this.department();
    const demand=computeDemand(input.baselineDemand,input.growthPercent);
    const options=optimizeCapacity({
      demand,currentDoctors:input.currentDoctors??d.activeDoctors,
      availableDoctors:input.availableDoctors??d.availableDoctors,
      rooms:input.rooms??d.rooms,
      visitsPerDoctor:input.visitsPerDoctor??d.visitsPerDoctor,
      extraDoctorCost:input.extraDoctorCost??d.extraDoctorCost,
      targetUtilizationPercent:input.targetUtilizationPercent
    });
    return {...options,robustness:analyzeDecisionRobustness(options.inputs,options.recommended.doctors),departmentName:d.name,baselineDemand:input.baselineDemand,growthPercent:input.growthPercent};
  }

  @Post('shift-allocation') shiftAllocation(@Body() input:ShiftAllocationDto){
    // Stateless deterministic allocation. No patient records or database writes.
    // ValidationPipe enforces nested, bounded three-window inputs before this method.
    return optimizeShiftAllocation(input);
  }

}
