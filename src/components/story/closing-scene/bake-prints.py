"""Bake original landscape prints with spatial cloud, terrain and lens sampling."""
import math
from pathlib import Path
import random

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

OUT = Path("public/story/closing")
STOCK = [
    # aspect, horizon / zenith, light, land, atmosphere, hill, seed, exposure
    (1.42, (.96,.75,.52), (.38,.56,.66), (.99,.83,.62), (.17,.26,.24), .51, .57, 97, 1.00),
    (1.62, (.97,.73,.42), (.51,.59,.65), (1.,.86,.55), (.30,.30,.19), .30, .48, 54, 1.07),
    (1.18, (.90,.82,.61), (.49,.66,.69), (1.,.90,.67), (.26,.34,.23), .35, .59, 132, 1.02),
    (.69, (.58,.68,.66), (.32,.45,.48), (.79,.84,.78), (.12,.24,.23), .66, .54, 31, .98),
    (1.32, (.61,.48,.52), (.21,.29,.44), (.89,.73,.61), (.13,.21,.24), .29, .62, 22, .83),
    (1.43, (.79,.59,.55), (.29,.39,.55), (.92,.78,.70), (.13,.23,.27), .59, .58, 24, .95),
]

def sat(value):
    return np.clip(value, 0., 1.)

def rgb(values):
    return np.asarray(values)

def make_print(spec, index):
    aspect, floor, top, sun, grass, mist, horizon, seed, exposure = spec
    width = 920 if aspect >= 1.1 else 570
    height = round(width / aspect)
    y, x = np.mgrid[:height,:width].astype('float32')
    x /= width
    y /= height
    rng = np.random.default_rng(seed)
    rnd = random.Random(seed)
    samples = {}

    def noise(nx, ny, key):
        handle = nx, ny, key
        if handle not in samples:
            block = rng.integers(0, 255, (ny, nx), dtype='uint8')
            sampled = Image.fromarray(block).resize((width,height), Image.Resampling.BICUBIC)
            samples[handle] = np.asarray(sampled,dtype='float32') / 255 - .5
        return samples[handle]

    def mix(a, b, factor):
        factor = np.asarray(factor)[...,None]
        return a * (1-factor) + b * factor

    sx = [.26,.75,.39,.59,.74,.22][index]
    sy = horizon - [.07,.13,.05,.19,.31,.09][index]
    r = ((x-sx)*aspect)**2 + ((y-sy)*1.12)**2
    direct = np.exp(-r * [6,7,7,5,10,8][index])
    grade = sat((y/(horizon+.07))**.87)
    sky = mix(rgb(top),rgb(floor),grade)
    sky = mix(sky,rgb(sun),direct*.52)
    cloud = noise(7,29,1)*.56 + noise(18,61,2)*.27 + noise(46,128,3)*.12 + noise(101,230,4)*.05
    cloud *= np.exp(-((y-.30)/.31)**2)
    sky = mix(sky,rgb(floor)*.72, sat((cloud-.008)*1.2))
    sky += (np.clip(-cloud-.065,0,1) * (.20 + direct*.5))[...,None] * rgb((1,.79,.57))
    if index in (1,4):
        radius = .019 if index==1 else .014
        disk = sat((radius-np.sqrt(r))*height*.8)
        sky = mix(sky,rgb((1,.94,.79)) if index==1 else rgb((.90,.85,.79)),disk*.97)
        sky += (np.exp(-r*250)*.11)[...,None]*rgb((1,.83,.58))

    result = sky
    forest_masks = []
    layers = 8
    for layer in range(layers):
        distance = layer/(layers-1)
        ridge = np.zeros(width,dtype='float32')
        u = np.linspace(0, 1, width)
        for octave, amp in [(3,.095),(5,.054),(9,.026),(19,.017),(38,.008),(86,.004),(176,.0017),(width,.0008)]:
            raw = rng.random(octave)
            ridge += np.interp(u,np.linspace(0,1,octave),raw) * amp
        slope = (u-.5)*(.16 if layer%2 else -.15)*distance
        gap = (.08 if index==3 else .035) * np.exp(-((u - .54 + .16*np.sin(layer))/.27)**2)
        base = horizon - .14 + layer*.053 + ridge + gap + slope
        if index==1:
            base -= .038 * np.sin(u*6.7 + layer*.75)
        if index==3:
            base += .020 * np.cos(u*7 + layer) + .110*np.exp(-((u-.56)/.23)**2) * distance
        crest = y - base[None,:]
        mask = sat(crest*height + .75)
        elevation = np.maximum(0,crest)
        texture = noise(17,21,5)*.15 + noise(38,59,6)*.08 + noise(127,117,7)*.07 + noise(270,227,8)*.043
        fronds = sat(texture + .31 + np.sin(x * 29 + layer *.68)*.09)
        land = rgb(grass) * (.68 + distance*.28) + texture[...,None] * rgb((.38,.52,.41))
        illumination = (.16 + .58 * direct) * fronds
        land = mix(land, rgb(sun)*(.54 if layer<3 else .56), illumination * (1.04 if index==1 else .65))
        fog = sat((1-distance)**1.5*.51 + np.exp(-elevation*13)*(.26+mist*.31))
        fog += np.exp(-((crest - .085 - .016*noise(14,23,9))/.039)**2) * mist * (.37 + .32*direct)
        haze = mix(rgb(top)*1.10, rgb(floor), .54+.37*direct)
        land = mix(land, haze, sat(fog))
        result = mix(result,land,mask)

        if layer >= 2:
            drawing = Image.new('L',(width,height))
            pen = ImageDraw.Draw(drawing)
            for _ in range(200 - layer*14):
                px = rnd.randrange(width)
                py = base[px]*height + rnd.uniform(0,height*(.018+.022*distance))
                tall = rnd.uniform(.007,.043) * height * (.46 + distance*.88)
                if layer == layers-1:
                    tall *= rnd.uniform(1.1,2.0)
                lean = rnd.uniform(-.105,.105)*tall
                ink = rnd.randrange(115,244)
                pen.line([(px+lean, py-tall),(px,py+2)],fill=ink,width=max(1,round(tall*.023)))
                tiers = max(8, int(tall*.6))
                for branch in range(tiers):
                    t = (branch+.5)/tiers
                    by = py - tall*(1-t)
                    bx = px+lean*(1-t)
                    spread = max(.4,tall*(t**.72)*.25)
                    for side in (-1,1):
                        end = bx+side*spread*rnd.uniform(.42,1.27)
                        yo = tall*rnd.uniform(-.095,.034)
                        pen.line([(bx,by),(end,by+yo)],fill=ink,width=max(1,int(tall*.033)))
                        if tall>17:
                            pen.line([(end,by+yo),(end-side*.17*spread,by+yo+rnd.uniform(-.13,.10)*tall)],fill=ink,width=1)
                            pen.line([(bx,by+1),(end,by+yo+2)],fill=int(ink*.8),width=1)
            forest = np.asarray(drawing,dtype='float32')/255
            forest_rgb = mix(rgb(grass)*.54,haze, .12+(1-distance)*.61)
            result = mix(result,forest_rgb,forest*.93)
            forest_masks.append(forest)
    # Film response and a little veiling glare in the wet air.
    vignette = 1-np.clip(((x-.48)*aspect)**2+(y-.48)**2,0,1)*.155
    sensor = rng.normal(0,.0084,(height,width))
    emulsion = noise(292,238,10)*.043 + sensor
    result = exposure * result * vignette[...,None] + emulsion[...,None]
    result[:, :, 0] += noise(143,168,11)*.009
    result[:, :, 2] -= noise(158,172,12)*.010
    im = Image.fromarray(np.uint8(sat(result)*255))
    im = im.filter(ImageFilter.GaussianBlur(.31 if index != 3 else .46))
    im.save(OUT/f"memory-{index+1}.webp",quality=93)
    
for n, photo in enumerate(STOCK):
    make_print(photo,n)
