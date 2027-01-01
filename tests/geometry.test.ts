import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync, statSync} from 'node:fs'
import type {BufferGeometry} from 'three'
import {makeCraft} from '../src/art/fighters'
import {Shipyard} from '../src/art/shipyard'
import {sector} from '../src/game/capital'
import {classes} from '../src/game/data'

function checkFan(geometry:BufferGeometry){
  const n=geometry.getAttribute('position').count
  assert.equal(n%3,0)
  const indices=geometry.index!.array
  assert.equal(indices.length,n)
  for(const attribute of ['position','normal','paint','uv']){
    const {array,itemSize}=geometry.getAttribute(attribute)
    for(let i=0;i<n;i++){
      const j=indices[i]
      if(j>i)assert.fail('An indexed face reads from a later polygon')
      if(i===j)continue
      for(let k=0;k<itemSize;k++)if(array[i*itemSize+k]!==array[j*itemSize+k])assert.fail('Weld crossed a '+attribute+' seam')
    }
  }
  return n/3
}

function checkCoating(id:string,meshes:BufferGeometry[]){
  const uv=readFileSync('public/textures/'+id+'.uv')
  const coords=new Uint32Array(uv.buffer,uv.byteOffset,uv.length/4)
  let offset=0
  for(const mesh of meshes){
    const a=mesh.index!.array
    for(let i=0;i<a.length;i++)if(coords[offset+i]!==coords[offset+a[i]])assert.fail('Occlusion seam on '+id)
    offset+=a.length
  }
  assert.equal(coords.length,offset,'Rebuild the occlusion map for '+id)
  assert.ok(statSync('public/textures/'+id+'-ao.webp').size>1000)
}

test('all faction airframes retain their face normals, coatings and engine sockets',()=>{
  for(const kind of classes){
    for(const team of [0,1] as const){
      const count=[]
      for(const lod of [0,1,2] as const){
        const frame=makeCraft(kind,team,lod)
        count.push(checkFan(frame.mesh))
        assert.ok(frame.jets.length>=1)
        if(lod===2&&team===0)checkCoating(kind,[frame.mesh])
      }
      assert.ok(count[1]>=count[0]&&count[2]>=count[1]&&count[0]>12)
    }
  }
})
test('capital LODs, sockets and hull breakup sections match the authored mesh data',()=>{
  const yard=new Shipyard()
  for(const c of [...sector(1),sector(2)[1],sector(3)[1]]){
    const h=yard.hull(c),low=yard.hull(c,true)
    const triangles=h.map(checkFan)
    assert.equal(h.length,2)
    assert.ok(low.map(checkFan).reduce((x,y)=>x+y)<triangles[0]+triangles[1])
    checkCoating(c.kind,h)
    for(const p of [...c.points.map(p=>p.system),'wreck','armor'] as const){
      const hi=checkFan(yard.part(p,c.team))
      assert.ok(checkFan(yard.part(p,c.team,true))<hi)
    }
  }
})
