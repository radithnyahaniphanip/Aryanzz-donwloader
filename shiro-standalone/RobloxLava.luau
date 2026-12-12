-- Simpan sebagai MapObbyLava.luau. Roblox Studio > Baseplate kosong:
-- ServerScriptService > + > Script. Ganti isinya, lalu gunakan Play, bukan Run.
-- Dibangun saat Play dengan material Roblox; tidak menghapus aset, tanpa plugin.
-- Uji: checkpoint berurutan, jatuh ke lava, fase pagar, dan finis dengan dua pemain.

local Players = game:GetService("Players")
local folderName = "ShiroVolcanoObby"
if workspace:FindFirstChild(folderName) then return end
local map = Instance.new("Model")
map.Name = folderName
map.Parent = workspace

local function rgb(r,g,b) return Color3.fromRGB(r,g,b) end
local function part(name, x,y,z, w,h,d, color, material, decor)
    local p=Instance.new("Part")
    p.Name=name
    p.Size=Vector3.new(w,h,d)
    p.Position=Vector3.new(x,y,z)
    p.Color=color
    p.Material=material
    p.Anchored=true
    if decor then p.CanCollide=false; p.CanTouch=false; p.CanQuery=false end
    p.Parent=map
    return p
end
local function sign(p,title,tint)
    local b=Instance.new("BillboardGui")
    b.Size=UDim2.fromOffset(270,44)
    b.StudsOffsetWorldSpace=Vector3.new(0,4,0)
    b.MaxDistance=52
    b.Parent=p
    local t=Instance.new("TextLabel")
    t.Size=UDim2.fromScale(1,1)
    t.Text=title
    t.TextColor3=tint
    t.TextStrokeTransparency=0.2
    t.BackgroundTransparency=1
    t.TextScaled=true
    t.Font=Enum.Font.GothamBold
    t.Parent=b
end
local function light(p,tint,range)
    local l=Instance.new("PointLight")
    l.Color=tint; l.Range=range; l.Brightness=1.7; l.Parent=p
end
local function playerAt(hit)
    local model=hit:FindFirstAncestorOfClass("Model")
    local hum=model and model:FindFirstChildOfClass("Humanoid")
    if not hum or hum.Health<=0 then return nil end
    local player=Players:GetPlayerFromCharacter(model)
    if player and player.Character==model then return player,hum end
end
local function kill(hit)
    local _,hum=playerAt(hit)
    if hum then hum.Health=0 end
end

local themes={
    {name="Terowongan Obsidian", tint=rgb(255,95,52), rock=rgb(43,34,48), lanes={0,2,-2,2,0}, widths={9,8,8,8,9}, ys={0,0,1,0,0}},
    {name="Tebing Basalt", tint=rgb(94,221,255), rock=rgb(36,58,70), lanes={0,-4,0,4,0}, widths={8,7,7,7,8}, ys={0,1,2,3,1}},
    {name="Jembatan Kristal", tint=rgb(190,126,255), rock=rgb(59,42,87), lanes={0,0,0,0,0}, widths={7,5,4,5,7}, ys={0,0,0,0,0}},
    {name="Pagar Panas", tint=rgb(255,194,66), rock=rgb(78,56,41), lanes={0,0,0,0,0}, widths={9,9,9,9,9}, ys={0,0,0,0,0}}
}
local material=Enum.Material
local y,segment=24,48
local lava=part("Laut Lava",0,y-9,96,72,2,218,rgb(241,92,24),material.CrackedLava,false)
lava.Touched:Connect(kill)
local playerStep, spawnAt={},{}
local lasers={}
local seed=Random.new(481)
local function checkpoint(i)
    local theme=themes[math.min(i+1,#themes)]
    local p=part("Checkpoint "..i,0,y,i*segment,16,2,12,theme.rock,material.Slate,false)
    local c=part("Marka Checkpoint "..i,0,y+1.05,i*segment,10,0.13,8,theme.tint,material.Neon,true)
    light(c,theme.tint,14)
    sign(p,i==#themes and "FINIS" or (i==0 and "MULAI • "..theme.name or "CHECKPOINT "..i.." • "..theme.name),theme.tint)
    spawnAt[i]=Vector3.new(0,y+5,i*segment)
    if i>0 then
        p.Touched:Connect(function(hit)
            local pl=playerAt(hit)
            if pl and playerStep[pl]==i-1 then
                playerStep[pl]=i
                pl:SetAttribute("ShiroCheckpoint",i)
                pl:SetAttribute("ShiroSelesai",i==#themes)
            end
        end)
    end
end
for i=0,#themes do checkpoint(i) end

for zone,t in ipairs(themes) do
    local start=(zone-1)*segment
    local span=zone==4 and 8 or 6
    for k=1,5 do
        local x,h,z=t.lanes[k],y+t.ys[k],start+k*8
        part(("Zona %d • Pijakan %d"):format(zone,k),x,h,z,t.widths[k],2,span,t.rock,material.Basalt,false)
        part("Tepi Neon",x,h+1.04,z,t.widths[k]-0.6,0.08,0.23,t.tint,material.Neon,true)
        if zone==4 and (k==2 or k==4) then
            local p=part("Pagar panas",x,h+2.15,z,9,1.2,1.2,t.tint,material.Neon,true)
            lasers[#lasers+1]=p
        end
    end
    for _,side in ipairs({-1,1}) do
        for k=1,6 do
            local h=seed:NextInteger(7,17)
            local x=side*seed:NextInteger(13,24)
            local z=start+k*7
            local stone=part("Pilar basalt",x,y-7+h/2,z,seed:NextInteger(3,6),h,5,t.rock,material.Basalt,true)
            stone.CFrame=stone.CFrame*CFrame.Angles(0,math.rad(seed:NextInteger(0,70)),math.rad(side*7))
            if k==2 or k==5 then
                local crystal=part("Kristal zona",x,y-7+h+1,z,1.5,4,1.5,t.tint,material.Neon,true)
                crystal.CFrame=crystal.CFrame*CFrame.Angles(0,0,math.rad(22*side))
                light(crystal,t.tint,12)
            end
        end
    end
end
local overlap=OverlapParams.new()
overlap.FilterType=Enum.RaycastFilterType.Exclude
overlap.FilterDescendantsInstances={map}
overlap.MaxParts=64
for index,p in ipairs(lasers) do
    task.spawn(function()
        while p.Parent do
            p.CanTouch=false; p.Transparency=0.82
            task.wait(index==1 and 2.7 or 3.2)
            if not p.Parent then return end
            p.Transparency=0.38
            task.wait(0.75)
            if not p.Parent then return end
            p.CanTouch=true; p.Transparency=0.02
            local ends=os.clock()+1.15
            while p.Parent and os.clock()<ends do
                for _,hit in ipairs(workspace:GetPartBoundsInBox(p.CFrame,p.Size,overlap)) do kill(hit) end
                task.wait(0.15)
            end
        end
    end)
end
local function setup(pl)
    if playerStep[pl]~=nil then return end
    playerStep[pl]=0
    pl:SetAttribute("ShiroCheckpoint",0); pl:SetAttribute("ShiroSelesai",false)
    local function place(char)
        local root=char:WaitForChild("HumanoidRootPart",8)
        local pos=spawnAt[playerStep[pl]]
        if root and pos and pl.Character==char then
            char:PivotTo(CFrame.lookAt(pos,pos+Vector3.new(0,0,1)))
        end
    end
    pl.CharacterAdded:Connect(place)
    if pl.Character then task.defer(place,pl.Character) end
end
Players.PlayerRemoving:Connect(function(pl) playerStep[pl]=nil end)
Players.PlayerAdded:Connect(setup)
for _,pl in ipairs(Players:GetPlayers()) do setup(pl) end
