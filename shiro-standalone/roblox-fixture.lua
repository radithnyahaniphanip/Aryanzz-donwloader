local events,objects,queue,characters={},{},{},{}
local function event()
    return {listeners={},Connect=function(self,f) table.insert(self.listeners,f) end,
      Fire=function(self,...) for _,fn in ipairs(self.listeners) do fn(...) end end}
end
local function enum() return setmetatable({},{__index=function(_,k)return k end}) end
Enum=setmetatable({},{__index=function()return enum() end})
local vm={}
local function vec(x,y,z) return setmetatable({X=x or 0,Y=y or 0,Z=z or 0},vm) end
vm.__add=function(a,b)return vec(a.X+b.X,a.Y+b.Y,a.Z+b.Z)end
vm.__sub=function(a,b)return vec(a.X-b.X,a.Y-b.Y,a.Z-b.Z)end
vm.__index=function(a,k)if k=="Magnitude" then return math.sqrt(a.X*a.X+a.Y*a.Y+a.Z*a.Z)end end
vm.__mul=function(a)return a end
Vector3={new=vec};CFrame={Angles=function()return vec(0,0,0)end,new=function(a)return a end,lookAt=function(a)return a end}
Color3={fromRGB=vec};UDim2={fromScale=vec,fromOffset=vec}
OverlapParams={new=function()return {}end}
Random={new=function()return {NextInteger=function(_,a,b)return math.floor((a+b)/2)end}end}
local function inst(class)
    local p={ClassName=class,Touched=event(),Triggered=event()}
    p.FindFirstChild=function(self,key)
      for _,o in ipairs(objects) do if o.Parent==self and o.Name==key then return o end end
    end
    p.Destroy=function(self) self.Parent=nil end
    table.insert(objects,p)
    return setmetatable(p,{__index=function(_,k)if k=="CFrame" then return p.Position end end})
end
Instance={new=inst}
workspace=inst("Workspace")
local overlapHits={}
workspace.GetPartBoundsInBox=function()return overlapHits end
local Players={PlayerAdded=event(),PlayerRemoving=event(),GetPlayers=function()return {}end,GetPlayerFromCharacter=function(_,m)return characters[m]end}
game={GetService=function(_,k)assert(k=="Players");return Players end}
local ticks=0
os.clock=function()return ticks end
task={spawn=function(fn)table.insert(queue,coroutine.create(fn))end,defer=function(f,...)f(...)end,wait=function()coroutine.yield()end}
local function advance(index)
    local good,err=coroutine.resume(queue[index]);assert(good,err)
end
local function get(name)
  for _,p in ipairs(objects) do if p.Name==name then return p end end
  error("not found: "..name)
end
local function user()
    local ch, root, hum=inst("Character"),inst("Root"),{Health=100}
    ch.WaitForChild=function(_,n)assert(n=="HumanoidRootPart");return root end
    ch.FindFirstChild=function(_,n)if n=="HumanoidRootPart" then return root end end
    ch.FindFirstChildOfClass=function(_,n)if n=="Humanoid" then return hum end end
    ch.PivotTo=function(_,pos)root.Position=pos end
    local pl={Character=ch,CharacterAdded=event(),attrs={}}
    pl.WaitForChild=function(_,n)assert(n=="PlayerGui");return inst("PlayerGui")end
    pl.SetAttribute=function(self,k,v)self.attrs[k]=v end
    local hit={FindFirstAncestorOfClass=function()return ch end}
    characters[ch]=pl
    Players.PlayerAdded:Fire(pl)
    return pl,root,hum,hit
end
local which=assert(os.getenv("GAME_FIXTURE"))
assert(loadfile(which))()
local a,ar,ah,hit=user()
local b,br,bh,bhit=user()
if which=="RobloxLava.luau" then
  assert(ar.Position.Z==0 and br.Position.Z==0)
  get("Checkpoint 2").Touched:Fire(hit)
  assert(a.attrs.ShiroCheckpoint==0)
  for i=1,4 do get("Checkpoint "..i).Touched:Fire(hit) end
  assert(a.attrs.ShiroSelesai and not b.attrs.ShiroSelesai)
  a.CharacterAdded:Fire(a.Character);assert(ar.Position.Z==192)
  get("Laut Lava").Touched:Fire(bhit);assert(bh.Health==0 and ah.Health==100)
  assert(#queue==2)
  overlapHits={hit};advance(1);assert(ah.Health==100)
  ticks=3;advance(1);assert(ah.Health==100)
  ticks=4;advance(1);assert(ah.Health==0)
  print("Lava: spawn, checkpoint order, second player isolation, finish, and lava touch pass.")
else
  local function fire(n,pl,root)
    pl=pl or a;root=root or ar
    local host=get(n);root.Position=host.Position
    for _,p in ipairs(objects) do if p.Parent==host and p.ClassName=="ProximityPrompt" then p.Triggered:Fire(pl);return end end
    error("missing prompt")
  end
  fire("Pintu Evakuasi");assert(a.attrs.ShiroEvakuasi==false)
  fire("Sekring 1");fire("Sekring 1");assert(a.attrs.ShiroSekring==1)
  fire("Sekring 2");fire("Sekring 3");assert(a.attrs.ShiroSekring==3)
  fire("Pintu Evakuasi");assert(a.attrs.ShiroEvakuasi and ar.Position.Z==-30)
  assert(b.attrs.ShiroSekring==0 and not b.attrs.ShiroEvakuasi and #queue==1)
  fire("Sekring 1",b,br);advance(2);ticks=71;advance(2)
  assert(bh.Health==0 and ah.Health==100)
  print("Horror: locked exit, fuse deduplication, separate progress, deadline timeout, escape passes.")
end
