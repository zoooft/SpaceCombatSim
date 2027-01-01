import assert from 'node:assert/strict'
import {build, createServer} from 'vite'
import {openGame} from './browser.mjs'

// Tests can run against an ephemeral local server, the production bundle or
// the portable HTML. The pilot is bundled into the test page only.
async function bundlePilot() {
  const built=await build({
    configFile:false, logLevel:'silent',
    build:{lib:{entry:'tests/pilot.ts',name:'Pilots',formats:['iife']},write:false,minify:true},
  })
  return (Array.isArray(built)?built[0]:built).output[0].code
}

export async function run(check,{manual=true,width=1280,height=720,args=[]}={}){
  let server,session
  const output=process.env.SHOTS!=='0'
  try{
    let url=process.env.GAME_URL
    if(!url){
      server=await createServer({
        logLevel:'error',server:{port:0,host:'127.0.0.1',hmr:false,open:false},
        optimizeDeps:{include:['three']},
      })
      await server.listen()
      url=server.resolvedUrls.local[0]
    }
    const location=new URL(url)
    if(manual)location.searchParams.set('test','1')
    session=await openGame({url:location.href,width,height,args,debug:process.env.DEBUG_GAME==='1'})
    const {page,capture,errors}=session
    page.setDefaultTimeout(25000)
    const snap=()=>page.evaluate(()=>riftwing.snapshot())
    const button=(name,id='')=>page.locator('[data-action="'+name+'"]'+(id?'[data-'+(name==='mission'?'level':'id')+'="'+id+'"]':'')).first()
    const wait=async name=>{
      await page.waitForFunction(name=>{
        const v=window.riftwing?.snapshot()
        return v?.ready&&!v.busy&&v.page===name
      },name,{polling:32})
    }
    const press=async(name,id='')=>button(name,id).click()
    const frame=async(name,dt=1/60)=>{
      if(manual)await page.evaluate(dt=>game.renderSample(dt),dt)
      if(name&&output)await capture(name)
      const state=await page.evaluate(()=>riftwing.check())
      assert.deepEqual(state,{contextLost:false,slotsValid:true,webglError:0},'WebGL and fleet state at '+name)
      assert.deepEqual(errors,[])
    }
    await wait('home')
    if(manual){
      const pilot=await bundlePilot()
      await page.addScriptTag({content:pilot+'\nwindow.TestPilot=Pilots.Pilot'})
    }
    await check({...session,snap,button,wait,press,frame})
    assert.deepEqual(errors,[])
  } catch(error) {
    if(session){
      const state=await session.page.evaluate(()=>window.riftwing?.snapshot()).catch(()=>null)
      if(state)console.error('Failure on',state.page,'sector',state.level,'at',state.battle?.time,state.battle?.objective)
      if(output)await session.capture('failure').catch(()=>{})
    }
    throw error
  } finally {
    await session?.close()
    await server?.close()
  }
}
