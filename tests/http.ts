import {spawn} from 'node:child_process'
import {randomUUID,randomBytes} from 'node:crypto'
import assert from 'node:assert/strict'
import {createServer} from 'node:net'
import {setTimeout as delay} from 'node:timers/promises'
import {prisma} from '@/lib/prisma'
import {signAccess} from '@/lib/auth-credentials'
import {garageAction,garageWrite} from '@/lib/garage-setup'
import {today,shift} from '@/lib/health'

async function test(){
  assert.equal(process.env.NODE_ENV,'test')
  assert.ok(!process.env.NOTIFICATION_WEBHOOK_URL&&!process.env.GOOGLE_VISION_API_KEY)
  const port=await new Promise<number>((resolve,reject)=>{
    const s=createServer()
    s.on('error',reject)
    s.listen(0,'127.0.0.1',()=>{const a=s.address();if(a&&typeof a==='object')s.close(()=>resolve(a.port))})
  })
  const base='http://127.0.0.1:'+port, root=base+'/api/v1'
  const proc=spawn(process.execPath,['node_modules/next/dist/bin/next','start','-H','127.0.0.1','-p',String(port)],{
    env:{...process.env,NODE_ENV:'production',APP_URL:base,OTP_DEV_MODE:'false',RIDER_UNKNOWN_ODOMETER_ENABLED:'true'},stdio:['ignore','inherit','inherit']
  })
  const ids:string[]=[]
  const catalogIds:string[]=[]
  const presetIds:string[]=[]
  let checks=0
  try{
    for(let i=0;i<80;i++){
      if(proc.exitCode!==null)throw new Error('Next exited before tests')
      if(await fetch(root+'/health').then(r=>r.ok).catch(()=>false))break
      await delay(250)
    }
    async function account(pro:boolean){
      const user=await prisma.user.create({data:{name:'HTTP Test',subscriptionTier:pro?'pro':'free'}})
      ids.push(user.id)
      const s=await prisma.authSession.create({data:{userId:user.id,expiresAt:new Date(Date.now()+900000),refreshHash:randomBytes(32).toString('hex')}})
      return signAccess(user.id,s.id)
    }
    const a=await account(true),b=await account(false)
    async function api(method:string,path:string,expected:number,input?:unknown,key?:string,token=a){
      const headers:Record<string,string>={Origin:base,'Content-Type':'application/json'}
      if(token)headers.Authorization='Bearer '+token
      if(key)headers['Idempotency-Key']=key
      const res=await fetch(root+path,{method,headers,body:input===undefined?undefined:JSON.stringify(input),signal:AbortSignal.timeout(12_000)})
      const response=await res.json()
      assert.equal(res.status,expected,method+' '+path+' = '+res.status+' '+JSON.stringify(response.error||{}))
      assert.ok(res.headers.get('cache-control')?.includes('no-store'))
      assert.equal(response.success,expected<400)
      checks++
      return response.data
    }
    for(const path of ['/','/workshop','/manifest.webmanifest','/sw.js','/icon-192.png']){
      const result=await fetch(base+path)
      assert.equal(result.status,200,'Static asset '+path)
      if(path==='/')assert.match(await result.text(),/Masuk ke Motiva/)
      else await result.body?.cancel()
      checks++
    }
    await api('GET','/health',200)
    await api('GET','/me',401,undefined,undefined,'')
    await api('GET','/me',200)
    const config=await api('GET','/config',200,undefined,undefined,'')
    assert.deepEqual(Object.keys(config).sort(),['googleClientId','vapidPublicKey'])
    await api('POST','/auth/otp/request',503,{channel:'email',destination:randomUUID()+'@example.test'},undefined,'')
    await api('PATCH','/me/preferences',422,{notificationChannels:['email']})
    assert.deepEqual((await api('PATCH','/me/preferences',200,{notificationChannels:[]})).notificationChannels,[])
    await api('GET','/fleet/overview',403,undefined,undefined,b)
    await api('GET','/fleet/overview?limit=1&limit=2',422)
    const presets=await api('GET','/component-templates?transmission=matic_cvt',200)
    assert.equal(presets.length,12)
    const payload={brand:'Yamaha',model:'NMAX 155',year:2024,currentOdometer:12000.15,transmissionType:'matic_cvt',isPrimary:true}
    await api('POST','/vehicles',422,{...payload,userId:ids[1]})
    await api('POST','/vehicles',422,{...payload,nickname:'N\0Max'})
    const vidKey=randomUUID()
    const [v,copy]=await Promise.all([1,2].map(()=>api('POST','/vehicles',201,payload,vidKey)))
    assert.equal(v.id,copy.id)
    const path='/vehicles/'+v.id
    await api('POST','/vehicles',409,{...payload,year:2025},vidKey)
    const electric=await api('POST','/vehicles',201,{...payload,model:'Volta',transmissionType:'electric'})
    const corrected=await api('POST','/vehicles/'+electric.id+'/odometer',201,{
      expectedOdometer:12000.15,odometerValue:11000,forceOverride:true
    })
    assert.equal(corrected.currentOdometer,11000)
    const fleet=await api('GET','/vehicles',200)
    assert.equal(fleet.filter((x:{isPrimary:boolean})=>x.isPrimary).length,1)
    assert.ok(fleet[0].id===electric.id)
    const overview=await api('GET','/fleet/overview?days=30&limit=2',200)
    assert.equal(overview.vehicleCount,2)
    assert.equal(overview.priorities.length,2)
    assert.ok(!JSON.stringify(overview).includes('plateNumber'))
    await api('PATCH',path,200,{isPrimary:true})
    await api('GET',path+'/dashboard',404,undefined,undefined,b)
    await api('DELETE',path,404,undefined,undefined,b)
    await api('POST',path+'/odometer',404,{odometerValue:15000},undefined,b)
    const dash=()=>api('GET',path+'/dashboard',200)
    const first=await dash()
    assert.equal(first.zones.length,6)
    assert.equal(first.components.length,12)
    assert.equal(first.maintenanceSummary.unknownIds.length,12)
    assert.equal(first.maintenanceSummary.attentionIds.length,0)
    assert.equal(first.components[0].maintenance.effectiveLifePct,null)
    assert.equal(first.odometer.source,'manual')
    assert.equal(first.lastService,null)
    const custom=await api('POST',path+'/components',201,{customName:'Uji',zoneKey:'engine',kmInterval:100,dayInterval:200})
    await api('PATCH',path+'/components/'+custom.id,200,{lastServiceDate:shift(today(),-5),lastServiceOdo:11910.15})
    assert.equal((await dash()).components[0].healthStatus,'red')
    await api('POST',path+'/odometer',201,{odometerValue:12002})
    await api('POST',path+'/odometer',409,{odometerValue:12001})
    await api('POST',path+'/odometer',201,{odometer_value:12001,force_override:true})
    await api('POST',path+'/odometer',409,{odometerValue:11900,forceOverride:true})
    await api('POST',path+'/odometer/ocr',422,{imageBase64:'invalid'})
    const row={serviceDate:today(),odometerAtService:12001,totalCost:65000,items:[{vehicleComponentId:custom.id,action:'replace'}]}
    await api('POST',path+'/service-records',422,{...row,serviceDate:shift(today(),1)})
    await api('POST',path+'/service-records',422,{...row,items:[{vehicleComponentId:randomUUID(),action:'replace'}]})
    const key=randomUUID()
    const records=await Promise.all(Array.from({length:5},()=>api('POST',path+'/service-records',201,row,key)))
    assert.equal(new Set(records.map(r=>r.id)).size,1)
    assert.equal((await api('GET',path+'/service-records',200)).length,1)
    assert.equal((await api('GET',path+'/service-records/'+records[0].id,200)).id,records[0].id)
    await api('GET',path+'/service-records/'+records[0].id,404,undefined,undefined,b)
    assert.equal((await dash()).components.find((c:{id:string})=>c.id===custom.id).effectiveLifePct,100)
    const serviced=await dash()
    assert.equal(serviced.lastService.id,records[0].id)
    assert.equal(serviced.components.find((c:{id:string})=>c.id===custom.id).maintenance.evidence,'replacement')
    const trip={distanceKm:1.25,durationSec:500,routeGeojson:{type:'LineString',coordinates:[[106,-6],[106.01,-6]]}}
    const tripKey=randomUUID()
    const duplicates=await Promise.all([1,2,3].map(()=>api('POST',path+'/trips',201,trip,tripKey)))
    assert.equal(new Set(duplicates.map(t=>t.id)).size,1)
    await Promise.all([1,2,3,4].map(()=>api('POST',path+'/trips',201,trip,randomUUID())))
    assert.equal((await dash()).vehicle.currentOdometer,12007.25)
    assert.equal((await api('GET',path+'/trips',200)).length,5)
    const traveled=await dash()
    assert.equal(traveled.odometer.source,'trip')
    assert.equal(traveled.activities.length,3)
    assert.ok(traveled.activities.every((item:{type:string})=>item.type==='trip'))
    assert.ok(!JSON.stringify(traveled).includes('coordinates'))
    const tPath=path+'/trips/'+duplicates[0].id
    assert.ok((await api('GET',tPath,200)).routeGeojson.coordinates)
    await api('GET',tPath,404,undefined,undefined,b)
    await api('DELETE',tPath,200)
    assert.equal((await dash()).vehicle.currentOdometer,12007.25)
    const cost=await api('GET',path+'/analytics/cost?year='+today().slice(0,4),200)
    assert.equal(cost.totalCost,65000)
    await api('GET',path+'/analytics/cost',403,undefined,undefined,b)
    const pdf=await fetch(root+path+'/service-records/export-pdf',{headers:{Authorization:'Bearer '+a}})
    assert.equal(pdf.headers.get('content-type'),'application/pdf')
    assert.equal(Buffer.from(await pdf.arrayBuffer()).subarray(0,5).toString(),'%PDF-');checks++
    const after=await api('GET',path+'/odometer/logs',200)
    assert.equal(after.length,8)
    await api('DELETE',path+'/service-records/'+records[0].id,200)
    const garage=await api('GET','/vehicles?attention=true',200)
    assert.equal(garage.length,2)
    assert.ok(garage[0].attention.some((part:{id:string})=>part.id===custom.id))
    assert.deepEqual(await api('GET','/vehicles?attention=true',200,undefined,undefined,b),[])
    const restored=await dash()
    const restoredPart=restored.components.find((c:{id:string})=>c.id===custom.id)
    assert.equal(restoredPart.healthStatus,'red')
    assert.equal(restoredPart.maintenance.evidence,'manual')
    assert.equal(restored.lastService,null)
    await api('POST',path+'/odometer',409,{odometerValue:15000,expectedOdometer:12001})
    await api('GET','/workshops/nearby?lat=-6.26&lng=106.81&radius_km=10&official_only=true',200)
    await api('GET','/workshop/me',403)
    await api('GET',path+'/service-records/export-pdf',403,undefined,undefined,b)
    await api('GET',path+'/trips',404,undefined,undefined,b)
    await api('GET',path+'/odometer/logs',404,undefined,undefined,b)
    await api('GET',path+'/service-records',404,undefined,undefined,b)
    const choices=await Promise.all([path,'/vehicles/'+electric.id].map(vehiclePath=>
      api('PATCH',vehiclePath,200,{isPrimary:true})))
    assert.equal(choices.length,2)
    const changed=await api('GET','/vehicles',200)
    assert.equal(changed.filter((item:{isPrimary:boolean})=>item.isPrimary).length,1)
    await api('PATCH',path,200,{isPrimary:true})
    await api('DELETE',path,200)
    assert.equal((await api('GET','/vehicles',200))[0].isPrimary,true)
    const setup='/garage/setup'
    const presetData={kind:'manufacturer',source:'Synthetic CI fixture',transmission:'matic_cvt' as const,
      actions:[{name:'Aksi fixture',zoneKey:'engine',kmInterval:1000,dayInterval:30}]}
    const preset1=await prisma.garagePreset.create({data:{...presetData,label:'Fixture v1'}})
    const preset2=await prisma.garagePreset.create({data:{...presetData,label:'Fixture v2'}})
    presetIds.push(preset1.id,preset2.id)
    const catalog=await prisma.garageCatalogEntry.create({data:{
      market:'ID',brand:'Fixture',model:'Motor',variant:'A',year:2024,transmission:'matic_cvt',
      provenance:'Synthetic CI fixture',revision:1,published:true,presetId:preset1.id,
    }})
    catalogIds.push(catalog.id)
    const draftRequest=(revision:number, presetVersionId:string, expected:unknown=null)=>({
      action:'draft',expected,selection:{path:'catalog',step:'review',
        catalog:{catalogEntryId:catalog.id,catalogRevision:revision},presetVersionId},
    })
    const ref=(draft:{id:string;revision:number})=>({draftId:draft.id,revision:draft.revision})
    const makeReview=(saved:{id:string;revision:number}, revision:number, presetVersionId:string)=>({
      action:'review',draft:ref(saved),intent:{identity:{kind:'catalog',catalogEntryId:catalog.id,catalogRevision:revision},
        presetVersionId,odometer:{status:'known',valueKm:0}},
    })
    const firstDraft=await api('POST',setup,200,draftRequest(1,preset1.id))
    assert.equal((await api('GET',setup,200)).draft.id,firstDraft.id)
    assert.equal((await api('GET',setup,200,undefined,undefined,b)).draft,null)
    assert.equal((await api('POST',setup,200,draftRequest(1,preset1.id,ref(firstDraft)))).expiresAt,firstDraft.expiresAt)
    const stale=await api('POST',setup,200,makeReview(firstDraft,1,preset1.id))
    await prisma.garageCatalogEntry.update({where:{id:catalog.id},data:{presetId:preset2.id}})
    await api('POST',setup,409,{...makeReview(firstDraft,1,preset1.id),action:'commit',operationId:stale.operationId})
    assert.equal((await api('GET',setup,200)).draft.selection.step,'details')
    const next=await api('POST',setup,200,draftRequest(2,preset2.id,ref(firstDraft)))
    await api('POST',setup,409,draftRequest(2,preset2.id,ref(firstDraft)))
    const review=makeReview(next,2,preset2.id)
    const reviewed=await api('POST',setup,200,review)
    const command={...review,action:'commit',operationId:reviewed.operationId}
    await api('GET',setup+'?operationId='+reviewed.operationId,404,undefined,undefined,b)
    const [one,two]=await Promise.all([api('POST',setup,200,command),api('POST',setup,200,command)])
    assert.deepEqual(one,two)
    assert.deepEqual(await api('GET',setup+'?operationId='+reviewed.operationId,200),one)
    await api('POST',setup,409,{...command,intent:{...command.intent,odometer:{status:'known',valueKm:1}}})
    const zero=(await api('GET','/vehicles/'+one.vehicleId+'/dashboard',200)).vehicle
    assert.deepEqual(zero.odometer,{status:'known',valueKm:0})
    assert.equal(zero.setupSnapshot.preset.id,preset2.id)
    assert.equal((await api('GET','/vehicles/'+one.vehicleId+'/dashboard',200)).components[0].remainingKm,null)
    assert.equal((await api('GET','/vehicles',200))[0].id,electric.id)
    const secondDraft=await api('POST',setup,200,draftRequest(2,preset2.id))
    const secondReview=makeReview(secondDraft,2,preset2.id)
    const timed=await api('POST',setup,200,secondReview)
    const sameReview=await api('POST',setup,200,{...secondReview,operationId:timed.operationId})
    assert.equal(sameReview.operationId,timed.operationId)
    await prisma.garageOperation.update({where:{id:timed.operationId},data:{expiresAt:new Date(Date.now()-1000)}})
    await api('POST',setup,409,{...secondReview,action:'commit',operationId:timed.operationId})
    const second=await api('POST',setup,200,secondReview)
    const another=await api('POST',setup,200,{...secondReview,action:'commit',operationId:second.operationId})
    assert.notEqual(another.vehicleId,one.vehicleId)
    await prisma.garageOperation.update({where:{id:second.operationId},data:{receiptUntil:new Date(0),expiresAt:new Date(0)}})
    assert.equal((await api('GET',setup+'?operationId='+second.operationId,200)).status,'expired')
    const manualDraft=await api('POST',setup,200,{action:'draft',expected:null,selection:{step:'review',path:'manual'}})
    await api('PATCH','/me/onboarding',200,{action:'skip'})
    assert.equal((await api('GET',setup,200)).draft.id,manualDraft.id)
    await api('POST',setup,200,{action:'restart',expected:ref(manualDraft)})
    const expiredDraft=await api('POST',setup,200,{action:'draft',expected:null,selection:{step:'review',path:'manual'}})
    await prisma.garageDraft.update({where:{id:expiredDraft.id},data:{expiresAt:new Date(0)}})
    assert.equal((await api('GET',setup,200)).draft,null)
    const privateDraft=await api('POST',setup,200,{action:'draft',expected:null,selection:{step:'review',path:'manual'}})
    const unknownReview={action:'review',draft:ref(privateDraft),intent:{
      identity:{kind:'manual',name:'Motor privat fixture'},odometer:{status:'unknown',valueKm:null},
    }}
    assert.notEqual(process.env.RIDER_UNKNOWN_ODOMETER_ENABLED,'true')
    await assert.rejects(garageWrite(ids[0],garageAction.parse(unknownReview)),{code:'UNKNOWN_ODOMETER_DISABLED'})
    const unknownOperation=await api('POST',setup,200,unknownReview)
    assert.doesNotMatch(JSON.stringify(await api('GET',setup,200)),/Motor privat fixture/)
    const unknownResult=await api('POST',setup,200,{...unknownReview,action:'commit',operationId:unknownOperation.operationId})
    const unknownPath='/vehicles/'+unknownResult.vehicleId
    const unknownDashboard=await api('GET',unknownPath+'/dashboard',200)
    assert.deepEqual(unknownDashboard.vehicle.odometer,{status:'unknown',valueKm:null})
    assert.equal(unknownDashboard.vehicle.currentOdometer,null)
    assert.equal((await api('GET','/me',200)).vehicles.find((item:{id:string})=>item.id===unknownResult.vehicleId).currentOdometer,null)
    assert.equal((await api('GET',setup,200,undefined,undefined,b)).catalog.length,1)
    await api('POST',unknownPath+'/trips',409,{distanceKm:2,durationSec:300})
    await api('POST',unknownPath+'/service-records',409,{...row,odometerAtService:10})
    await api('PATCH',unknownPath,409,{autoEstimateEnabled:true})
    await api('POST',unknownPath+'/odometer',409,{odometerValue:10})
    assert.deepEqual(await api('GET',unknownPath+'/trips',200),[])
    assert.deepEqual(await api('GET',unknownPath+'/service-records',200),[])
    assert.deepEqual(await api('GET',unknownPath+'/odometer/logs',200),[])
    const baseline = await Promise.all([18,19].map(odometerValue=>fetch(root+unknownPath+'/odometer',{
      method:'POST',headers:{Origin:base,Authorization:'Bearer '+a,'Content-Type':'application/json'},
      body:JSON.stringify({odometerValue,firstReading:true}),
    })))
    assert.deepEqual(baseline.map(response=>response.status).sort(),[201,409])
    await Promise.all(baseline.map(response=>response.json()))
    const log = await api('GET',unknownPath+'/odometer/logs',200)
    assert.equal(log.length,1)
    assert.equal(log[0].deltaKm,0)
    await api('POST',unknownPath+'/trips',201,{distanceKm:2,durationSec:300})
    assert.equal((await api('GET',unknownPath+'/dashboard',200)).vehicle.currentOdometer,log[0].odometerValue+2)
    const life=(id:string)=>'/vehicles/'+id+'/lifecycle'
    const current=(await api('GET',life(electric.id),200)).vehicle
    const replacement=(await api('GET',life(one.vehicleId),200)).vehicle
    const historyBefore=await api('GET','/vehicles/'+electric.id+'/odometer/logs',200)
    const activeArchive={action:'archive',revision:current.lifecycleRevision,wasActive:true,
      activeReplacementId:replacement.id,primaryReplacementId:replacement.id}
    await api('POST',life(electric.id),400,activeArchive)
    await api('POST',life(electric.id),404,activeArchive,randomUUID(),b)
    await api('POST',life(electric.id),409,{...activeArchive,activeReplacementId:randomUUID()},randomUUID())
    await api('POST',life(electric.id),409,{...activeArchive,revision:current.lifecycleRevision+1},randomUUID())
    const archiveKey=randomUUID()
    const archived=await api('POST',life(electric.id),200,activeArchive,archiveKey)
    assert.deepEqual(await api('POST',life(electric.id),200,activeArchive,archiveKey),archived)
    assert.ok(archived.archivedAt)
    const activeAfter=await api('GET','/vehicles',200)
    assert.ok(activeAfter.find((row:{id:string;isPrimary:boolean})=>row.id===replacement.id)?.isPrimary)
    assert.ok(!activeAfter.some((row:{id:string})=>row.id===electric.id))
    const meAfter=await api('GET','/me',200)
    assert.ok(!meAfter.vehicles.some((row:{id:string})=>row.id===electric.id))
    assert.ok((await api('GET','/vehicles?status=all',200)).find((row:{id:string})=>row.id===electric.id).archivedAt)
    assert.deepEqual((await api('GET','/vehicles?status=archived',200)).map((row:{id:string})=>row.id),[electric.id])
    const electricPath='/vehicles/'+electric.id
    assert.deepEqual(await api('GET',electricPath+'/odometer/logs',200),historyBefore)
    for(const [method,url,data] of [
      ['PATCH',electricPath,{isPrimary:true}], ['DELETE',electricPath,undefined],
      ['POST',electricPath+'/odometer',{odometerValue:11001}],
      ['POST',electricPath+'/trips',{distanceKm:2,durationSec:300}],
      ['POST',electricPath+'/service-records',{...row,odometerAtService:11000}],
      ['POST',electricPath+'/components',{customName:'Arsip',zoneKey:'engine',kmInterval:10,dayInterval:10}],
    ] as const) await api(method,url,409,data)
    await api('POST',life(electric.id),409,{action:'restore',revision:archived.lifecycleRevision,odometerValue:10999},randomUUID())
    const restoredVehicle=await api('POST',life(electric.id),200,{action:'restore',revision:archived.lifecycleRevision,odometerValue:11001},randomUUID())
    assert.equal(restoredVehicle.id,electric.id)
    assert.equal(restoredVehicle.isPrimary,false)
    assert.equal(restoredVehicle.archivedAt,null)
    assert.equal(restoredVehicle.estimateLocked,true)
    const readings=await api('GET',electricPath+'/odometer/logs',200)
    assert.equal(readings[0].source,'restore')
    assert.equal(readings[0].deltaKm,0)
    assert.deepEqual(readings.slice(1),historyBefore)

    const only=await prisma.vehicle.create({data:{
      userId:ids[1],brand:'Fixture',model:'Akhir',nickname:'Akhir',isPrimary:true,odometerKnown:false,
    }})
    const finalArchive=await api('POST',life(only.id),200,{action:'archive',revision:0,wasActive:true},randomUUID(),b)
    assert.deepEqual(await api('GET','/vehicles',200,undefined,undefined,b),[])
    const baselineRestore=await api('POST',life(only.id),200,
      {action:'restore',revision:finalArchive.lifecycleRevision,odometerValue:0},randomUUID(),b)
    assert.deepEqual(baselineRestore.odometer,{status:'known',valueKm:0})
    assert.equal(baselineRestore.isPrimary,false)
    console.log('HTTP checks passed: '+checks)
  }finally{
    proc.kill('SIGTERM')
    await prisma.user.deleteMany({where:{id:{in:ids}}})
    await prisma.garageCatalogEntry.deleteMany({where:{id:{in:catalogIds}}})
    await prisma.garagePreset.deleteMany({where:{id:{in:presetIds}}})
    await prisma.$disconnect()
  }
}
test().catch(e=>{console.error(e.message);process.exitCode=1})
