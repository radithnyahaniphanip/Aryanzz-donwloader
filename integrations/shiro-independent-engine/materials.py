"""Stable stylized surface texture on projected quad faces (not physical PBR)."""
import math

def draw_material(draw,points,rgb,material,seed):
    draw.polygon(points,fill=rgb)
    if material=='smooth' or len(points)!=4:return
    a,b,c,d=points
    area=abs(sum(points[i][0]*points[(i+1)%4][1]-points[(i+1)%4][0]*points[i][1] for i in range(4)))/2
    if area<120:return
    n=max(2,min(8,int(math.sqrt(area)/12)))
    def at(u,v):return ((1-v)*((1-u)*a[0]+u*b[0])+v*((1-u)*d[0]+u*c[0]),(1-v)*((1-u)*a[1]+u*b[1])+v*((1-u)*d[1]+u*c[1]))
    for j in range(n):
        for i in range(n):
            noise=((seed+i*73856093+j*19349663)^((i+1)*(j+3)*83492791))%29-14
            if material=='wood': noise=(i%3-1)*12+noise//3
            elif material=='brick':noise+=-22 if (j%3==0 or (i+j//2)%5==0) else 4
            elif material=='fabric':noise=noise//2+(4 if (i+j)%2 else -4)
            shade=tuple(max(0,min(255,int(v)+noise)) for v in rgb)
            draw.polygon([at(i/n,j/n),at((i+1)/n,j/n),at((i+1)/n,(j+1)/n),at(i/n,(j+1)/n)],fill=shade)
