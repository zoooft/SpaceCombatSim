import { WebGLRenderer, PerspectiveCamera } from 'three'
import { PaintShop } from './art/materials'
import { Airframes } from './art/library'
import { Showcase } from './art/showcase'
import { title } from './ui/title'
import './ui/deck.css'

const canvas=document.querySelector<HTMLCanvasElement>('#space')!
const renderer=new WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'})
const camera=new PerspectiveCamera(48,innerWidth/innerHeight,.2,8000)
const paint=new PaintShop()
const library=new Airframes(paint)
const show=new Showcase(library)
function resize(){
  renderer.setSize(innerWidth,innerHeight,false)
  camera.aspect=innerWidth/innerHeight
  camera.updateProjectionMatrix()
}
resize()
window.addEventListener('resize',resize)
document.querySelector('#deck')!.innerHTML=title(false,false,false)
await show.init()
show.lightSet()
function render(t=0) {
  show.frame(camera,t,1/60,0,0,1,innerHeight)
  renderer.render(show.scene,camera)
  return renderer.info.render
}
Object.assign(window,{render,show,paint,camera,library,renderer})
render()
