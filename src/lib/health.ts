import type { Vehicle, VehicleComponent } from '@prisma/client'
import { odometerView } from './odometer-state'

const DAY = 86_400_000
export const today=(instant=new Date())=>new Date(instant.getTime()+7*3_600_000).toISOString().slice(0,10)
export const shift=(date:string,delta:number)=>new Date(Date.parse(date)+delta*DAY).toISOString().slice(0,10)
export const zones=['engine','cooling_intake','fluids_battery','wheels_brakes','transmission','fuel'] as const
type VehicleState = Pick<Vehicle,'currentOdometer'|'dailyAvgKm'> & Partial<Pick<Vehicle,'odometerKnown'>>
type ComponentState = Pick<VehicleComponent,'lastServiceOdo'|'lastServiceDate'|'kmInterval'|'dayInterval'>
export type HealthStatus='red'|'yellow'|'green'

/** Calendar dates stored as SQL DATE. Classify before rounding for display. */
export function health(v:VehicleState,c:ComponentState,asOf=today()){
  if(c.kmInterval<=0||c.dayInterval<=0)throw new RangeError('Interval harus positif')
  const elapsedDays=Math.round((Date.parse(asOf)-Date.parse(c.lastServiceDate.toISOString().slice(0,10)))/DAY)
  const remainingDays=c.dayInterval-elapsedDays
  const usedHundredths=Math.round(Number(v.currentOdometer)*100)-Math.round(Number(c.lastServiceOdo)*100)
  const leftHundredths=c.kmInterval*100-usedHundredths
  const remainingKm=leftHundredths/100
  const pct=(left:number,limit:number)=>Math.min(100,Math.max(0,100*left/limit))
  const km=pct(leftHundredths,c.kmInterval*100)
  const time=pct(remainingDays,c.dayInterval)
  const effective=Math.min(km,time)
  const healthStatus:HealthStatus=effective<=10?'red':effective<=30?'yellow':'green'
  const dailyHundredths=Math.round(Number(v.dailyAvgKm)*100)
  const byDistance=leftHundredths<=0?0:dailyHundredths>0?leftHundredths/dailyHundredths:Infinity
  const estimatedDays=Math.max(0,Math.floor(Math.min(remainingDays,byDistance)))
  return {lifeKmPct:km,lifeTimePct:time,effectiveLifePct:effective,healthStatus,
    remainingKm,remainingDays,estimatedDays,estimatedDueDate:shift(asOf,estimatedDays)}
}
export function wearFor(components:Pick<VehicleComponent,'id'|'isActive'|'customName'|'kmInterval'>[],km:number){
  return components.filter(c=>c.isActive!==false).map(c=>({
    vehicleComponentId:c.id,name:c.customName,pct:Number((km*100/c.kmInterval).toFixed(8))
  })).sort((a,b)=>b.pct-a.pct)
}
type Evidence = Pick<VehicleComponent, 'baseKmConfirmed'|'baseDateConfirmed'|'hasReplacement'>
const priority = {overdue: 0, due: 1, soon: 2, unknown: 3, scheduled: 4}
type Status = keyof typeof priority

function maintenanceStatus(km: number | null, days: number | null, pct: number): Status {
  if ((km !== null && km < 0) || (days !== null && days < 0)) return 'overdue'
  if (km === 0 || days === 0) return 'due'
  if (pct <= 30) return 'soon'
  if (km === null || days === null) return 'unknown'
  return 'scheduled'
}

export function needsAttention(status: Status) {
  return priority[status] <= priority.soon
}

export function maintenance(v: VehicleState, c: ComponentState & Evidence, asOf = today(), raw = health(v,c,asOf)) {
  const kmKnown = v.odometerKnown !== false && (c.hasReplacement || c.baseKmConfirmed)
  const dateKnown = c.hasReplacement || c.baseDateConfirmed
  const km = kmKnown ? raw.remainingKm : null
  const days = dateKnown ? raw.remainingDays : null
  const kmPct = kmKnown ? raw.lifeKmPct : Infinity
  const dayPct = dateKnown ? raw.lifeTimePct : Infinity
  const pct = Math.min(kmPct, dayPct)
  const evidence = c.hasReplacement && kmKnown ? 'replacement' : kmKnown && dateKnown ? 'manual'
    : kmKnown || dateKnown ? 'partial' : 'unknown'
  const status = maintenanceStatus(km,days,pct)
  const average = Number(v.dailyAvgKm)
  const distanceDays = km !== null && average > 0
    ? Math.floor(Math.round(km * 100) / Math.round(average * 100)) : Infinity
  const projection = Math.min(days ?? Infinity, distanceDays)
  const distanceFirst = status === 'overdue' ? km !== null && km < 0 : kmPct <= dayPct
  const calendarFirst = status === 'overdue' ? days !== null && days < 0 : dayPct <= kmPct
  const reason = evidence === 'unknown' ? null : distanceFirst && calendarFirst ? 'both'
    : distanceFirst ? 'distance' : 'calendar'
  return {
    status, evidence, reason, remainingKm: km, remainingDays: days,
    targetKm: kmKnown ? (Math.round(Number(c.lastServiceOdo) * 100) + c.kmInterval * 100) / 100 : null,
    calendarDueDate: days === null ? null : shift(asOf, days),
    projectedDate: projection >= 0 && projection <= (Date.parse('9999-12-31') - Date.parse(asOf)) / DAY
      && status !== 'overdue' && status !== 'due'
      ? shift(asOf, projection) : null,
    effectiveLifePct: Number.isFinite(pct) ? pct : null
  }
}

export function dashboard<T extends VehicleComponent>(vehicle:Vehicle,components:T[],asOf=today()){
  const rows=components.map(c=>{
    const raw=health(vehicle,c,asOf)
    const assessed=maintenance(vehicle,c,asOf,raw)
    const comparable=vehicle.odometerKnown && !vehicle.estimateLocked ? raw : {
      ...raw, lifeKmPct:assessed.remainingKm===null ? null : raw.lifeKmPct,
      remainingKm:assessed.remainingKm, effectiveLifePct:assessed.effectiveLifePct,
      healthStatus:assessed.effectiveLifePct===null ? null :
        assessed.effectiveLifePct<=10 ? 'red' : assessed.effectiveLifePct<=30 ? 'yellow' : 'green',
      lifeTimePct:assessed.remainingDays===null ? null : raw.lifeTimePct,
      remainingDays:assessed.remainingDays,estimatedDueDate:assessed.projectedDate ?? assessed.calendarDueDate,
      estimatedDays:assessed.projectedDate ? Math.round((Date.parse(assessed.projectedDate)-Date.parse(asOf))/DAY) : assessed.remainingDays,
    }
    return {...c,...comparable,maintenance:assessed}
  }).sort((a,b)=>
    Number(b.isActive)-Number(a.isActive) ||
    priority[a.maintenance.status]-priority[b.maintenance.status] ||
    (a.maintenance.effectiveLifePct ?? 101)-(b.maintenance.effectiveLifePct ?? 101) ||
    (a.maintenance.projectedDate ?? '9999').localeCompare(b.maintenance.projectedDate ?? '9999') ||
    a.customName.localeCompare(b.customName,'id') || a.id.localeCompare(b.id))
  const active=rows.filter(c=>c.isActive)
  const attentionIds=active.filter(c=>needsAttention(c.maintenance.status)).map(c=>c.id)
  const unknownIds=active.filter(c=>c.maintenance.status==='unknown').map(c=>c.id)
  const upcomingIds=active.filter(c=>c.maintenance.status==='scheduled')
    .sort((a,b)=>(a.maintenance.projectedDate ?? '9999').localeCompare(b.maintenance.projectedDate ?? '9999'))
    .map(c=>c.id)
  const zonesSummary=zones.map(zoneKey=>{
    const group=active.filter(c=>c.zoneKey===zoneKey).sort((a,b)=>(a.effectiveLifePct??101)-(b.effectiveLifePct??101))
    return {zoneKey,count:group.length,healthStatus:group[0]?.healthStatus??null,effectiveLifePct:group[0]?.effectiveLifePct??null}
  })
  return {vehicle:odometerView(vehicle),asOf,components:rows,zones:zonesSummary,maintenanceSummary:{attentionIds,unknownIds,upcomingIds}}
}

