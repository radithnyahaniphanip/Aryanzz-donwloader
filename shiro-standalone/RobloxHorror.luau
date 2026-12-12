-- Simpan sebagai MapHorror.luau. Roblox Studio > Baseplate kosong:
-- ServerScriptService > + > Script, tempel isinya, lalu klik Play.
-- Game: kumpulkan 3 sekring, kembali ke pintu keluar sebelum 70 detik habis.
-- Timer mulai dari sekring pertama. Progres per pemain, reset ketika mati.
local Players=game:GetService("Players")
if workspace:FindFirstChild("ShiroPowerOutage") then return end
local map=Instance.new("Model"); map.Name="ShiroPowerOutage"; map.Parent=workspace
local rgb=Color3.fromRGB
local baseY=22
local color=rgb(34,45,50)
local danger=rgb(255,61,60)
local safe=rgb(119,255,169)
local M=Enum.Material
local function part(n,pos,size,c,m)
    local p=Instance.new("Part")
    p.Name=n; p.Anchored=true; p.Position=pos; p.Size=size
    p.Color=c; p.Material=m; p.Parent=map
    return p
end
local function V(x,y,z) return Vector3.new(x,baseY+y,z) end
part("Lantai beton",V(0,0,55),Vector3.new(36,2,132),color,M.Concrete)
part("Dinding barat",V(-18,6,55),Vector3.new(2,12,132),color,M.Concrete)
part("Dinding timur",V(18,6,55),Vector3.new(2,12,132),color,M.Concrete)
part("Dinding belakang",V(0,6,-11),Vector3.new(36,12,2),color,M.Concrete)
part("Dinding depan",V(0,6,121),Vector3.new(36,12,2),color,M.Concrete)
part("Plafon",V(0,12,55),Vector3.new(36,1,132),color,M.Metal)
for i,z in ipairs({22,49,77,104}) do
    local left=i%2==0 and -1 or 1
    part("Sekat ruangan",V(left*11,5,z),Vector3.new(12,8,2),color,M.CorrodedMetal)
    local lamp=part("Lampu darurat "..i,V(0,10,z),Vector3.new(2.8,0.35,1.2),danger,M.Neon)
    local l=Instance.new("PointLight"); l.Color=danger; l.Range=18
    l.Brightness=i==3 and 0.6 or 2; l.Shadows=true; l.Parent=lamp
    for _,side in ipairs({-1,1}) do
        part("Pipa servis",V(side*15,9,z),Vector3.new(1,1,18),rgb(66,86,84),M.Metal)
    end
end
local door=part("Pintu Evakuasi",V(0,4,116),Vector3.new(9,7,1.2),rgb(40,83,66),M.DiamondPlate)
local exitLamp=part("Tanda Keluar",V(0,8,115.3),Vector3.new(7,0.35,0.5),safe,M.Neon)
local exitLight=Instance.new("PointLight")
exitLight.Color=safe; exitLight.Range=15; exitLight.Brightness=2; exitLight.Parent=exitLamp
local finish=V(0,5,-30)
part("Evakuasi Berhasil",V(0,0,-30),Vector3.new(20,2,12),safe,M.Slate)

local function prompt(on,name,verb)
    local p=Instance.new("ProximityPrompt")
    p.ObjectText=name; p.ActionText=verb; p.MaxActivationDistance=8
    p.HoldDuration=0.45; p.RequiresLineOfSight=true; p.Parent=on
    return p
end
local runs={}
local function rootFor(pl,near)
    local ch=pl.Character
    local root=ch and ch:FindFirstChild("HumanoidRootPart")
    local hum=ch and ch:FindFirstChildOfClass("Humanoid")
    if not root or not hum or hum.Health<=0 then return nil end
    if near and (root.Position-near.Position).Magnitude>9.5 then return nil end
    return root,hum
end
local function say(run,text)
    if run.label and run.label.Parent then run.label.Text=text end
end
local function clockRun(pl,r)
    local deadline=os.clock()+70
    r.deadline=deadline
    task.spawn(function()
        while runs[pl]==r and not r.done do
            local left=math.max(0,math.ceil(deadline-os.clock()))
            if left==0 then
                r.done=true; say(r,"Waktu habis. Mencoba lagi…")
                local _,hum=rootFor(pl); if hum then hum.Health=0 end
                break
            end
            say(r,("Sekring %d/3   •   %d detik"):format(r.count,left))
            task.wait(0.25)
        end
    end)
end
local function setup(pl)
    local function start(ch)
        if not ch:WaitForChild("HumanoidRootPart",8) or pl.Character~=ch then return end
        local old=runs[pl]
        if old and old.character==ch then return end
        local journal={character=ch,items={},count=0,done=false}
        runs[pl]=journal
        pl:SetAttribute("ShiroSekring",0); pl:SetAttribute("ShiroEvakuasi",false)
        local pos=V(0,4,0)
        ch:PivotTo(CFrame.lookAt(pos,pos+Vector3.new(0,0,1)))
        local pg=pl:WaitForChild("PlayerGui",8)
        if not pg or runs[pl]~=journal then return end
        local g=pg:FindFirstChild("ShiroEscapeStatus")
        if g then g:Destroy() end
        g=Instance.new("ScreenGui");g.Name="ShiroEscapeStatus";g.ResetOnSpawn=true
        local l=Instance.new("TextLabel");l.Size=UDim2.fromScale(0.84,0.07)
        l.Position=UDim2.fromScale(0.08,0.045);l.BackgroundColor3=rgb(12,20,24)
        l.TextColor3=rgb(232,255,240);l.TextWrapped=true;l.TextScaled=true
        l.Text="TEMUKAN 3 SEKRING • timer mulai saat sekring pertama"
        l.Parent=g;g.Parent=pg;journal.label=l
    end
    pl.CharacterAdded:Connect(start)
    if pl.Character then task.defer(start,pl.Character) end
end
local function addFuse(i,pos)
    local lamp=part("Sekring "..i,pos,Vector3.new(1.6,1.5,0.9),rgb(255,184,74),M.Neon)
    prompt(lamp,"Sekring "..i,"Ambil").Triggered:Connect(function(pl)
        local r=runs[pl]
        if not r or r.done or r.character~=pl.Character or r.items[i] or not rootFor(pl,lamp) then return end
        r.items[i]=true;r.count=r.count+1;pl:SetAttribute("ShiroSekring",r.count)
        if not r.deadline then clockRun(pl,r) end
    end)
end
addFuse(1,V(-11,2,30));addFuse(2,V(11,2,58));addFuse(3,V(-11,2,94))
prompt(door,"Pintu evakuasi","Periksa pintu").Triggered:Connect(function(pl)
    local r=runs[pl]
    if not r or r.done or r.character~=pl.Character or not rootFor(pl,door) then return end
    if r.count<3 then say(r,"Butuh 3 sekring untuk membuka pintu.");return end
    if os.clock()>=r.deadline then return end
    r.done=true;pl:SetAttribute("ShiroEvakuasi",true)
    say(r,"EVAKUASI BERHASIL");pl.Character:PivotTo(CFrame.new(finish))
end)
Players.PlayerRemoving:Connect(function(pl) runs[pl]=nil end)
Players.PlayerAdded:Connect(setup)
for _,pl in ipairs(Players:GetPlayers()) do setup(pl) end
