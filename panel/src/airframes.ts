// Original top-view instrument drawings. Coordinates are schematic, nose up.
// Each region names the structural channels it represents, never a sprite or a station index.
export type Region = { parts: string[]; d: string; mirror: boolean }
type Point = [number, number]
type Wing = [number, number, number, number, number, number]
const poly = (...points: Point[]) => 'M' + points.join('L') + 'Z'
const disk = (x:number,y:number,r:number) => `M${x-r} ${y}a${r} ${r} 0 1 0 ${2*r} 0a${r} ${r} 0 1 0 ${-2*r} 0`

export function drawing(model: string) {
  const regions: Region[] = []
  function add(names: string, d: string, mirror = false) {
    regions.push({parts:names.split(' ').map(key=>key==='floorFront'?'floor _F':key), d, mirror})
  }
  // '*' substitutes the aircraft side, including FL/FR and RL/RR pairs.
  function pair(names: string, d: string) {
    add(names.replaceAll('*','L'), d, true)
    add(names.replaceAll('*','R'), d)
  }
  function pod(x:number,y:number,w:number,h:number) {
    return poly([x-w*.65,y],[x+w*.65,y],[x+w,y+4],[x+w*.72,y+h],[x-w*.72,y+h],[x-w,y+4])
  }
  // A tapered outer panel, split along its span and at the control surface hinge.
  function wing([root,tip,front,back,outer,edge]:Wing, sections:string[], flap:string, aileron:string) {
    const point=(t:number,f:number):Point=>{
      const lead=front+(outer-front)*t, trail=back+(edge-back)*t
      return [root+(tip-root)*t, lead+(trail-lead)*f]
    }
    sections.forEach((name,i)=>{
      const a=i/sections.length,b=(i+1)/sections.length
      pair(name,poly(point(a,0),point(b,0),point(b,.73),point(a,.73)))
    })
    pair(flap,poly(point(0,.73),point(.48,.73),point(.48,1),point(0,1)))
    pair(aileron,poly(point(.48,.73),point(1,.73),point(1,1),point(.48,1)))
  }
  switch(model) {
    case 'Fighter1':
      pair('canard_*','M10 41L34 67V76L12 72Z')
      pair('wing1a_*','M14 76L29 96V132L12 124Z')
      pair('wing1b_*','M12 124L29 132V156L10 187Z')
      pair('wing2_*','M29 96L65 123V140L29 143Z')
      pair('flap_*','M29 143L46 142V151L29 156Z')
      pair('aileron_*','M46 142L65 140V145L46 151Z')
      pair('wingtip_*','M65 123L68 115V148L65 145Z')
      pair('cheek_*','M9 32L18 52V82L10 94Z')
      pair('intake_*',pod(12,54,4,28))
      add('fuselage','M-10 43H10L15 90V122H-15V90Z')
      pair('weaponbay_*','M4 109H15L13 161L6 154Z')
      add('tail','M-14 151H14L12 177L8 194H-8L-12 177Z')
      add(model,pod(0,112,10,77))
      add('vstab1 vstab2 rudder','M0 129L4 158L0 180L-4 158Z')
      add('nose','M0 3Q6 10 10 25H-10Q-6 10 0 3Z')
      add('cockpit','M-10 25H10L8 61L0 69L-8 61Z')
      break
    case 'SmallFighter1':
      pair('wingRoot_*','M9 52L19 74L24 95L11 115Z')
      pair('wing1a_*','M12 89L24 95L38 110L25 135L10 131Z')
      pair('wing1b_*','M10 131L25 135L31 158L10 161Z')
      pair('wing2a_*','M38 110L59 132L53 145L25 135Z')
      pair('wing2b_*','M25 135L53 145L51 155L31 158Z')
      pair('wingtip_*','M59 132L64 138V162L60 156L53 145Z')
      pair('aileron_*','M41 156L60 151L64 154V162L41 165Z')
      pair('elevator_*','M12 160L41 156V165L23 169Z')
      pair('tail_*','M11 160L32 182V195L13 191Z')
      pair('vstab_*','M12 158L18 167L17 194L11 189Z')
      pair('rudder_*','M17 183L32 189V195L17 192Z')
      add(model,'M-13 76H13L10 141H-10Z')
      add('fuselage_R','M-12 135H12L13 164L10 184H-10L-13 164Z')
      pair('gearBay_*','M15 109L25 115L24 135L15 142Z')
      pair('weaponBay_*','M10 98L15 109V144L9 149Z')
      add('engine',pod(0,124,10,49))
      add('nozzle','M-9 173H9V189L0 193L-9 189Z')
      add('nose','M0 4Q5 5 11 25H-11Q-5 5 0 4Z')
      add('intake','M-11 25H11L18 70L13 102H-13L-18 70Z')
      add('cockpit','M0 27Q13 34 9 57L5 64H-5L-9 57Q-13 34 0 27Z')
      add('liftFan',disk(0,80,11))
      break
    case 'Multirole1':
      pair('wingRoot_*','M9 58L20 64L27 91L20 113L9 106Z')
      pair('wing1_F*','M12 84L27 91L45 103V111L25 103L12 104Z')
      pair('wing2_F*','M45 103L66 116V122L45 111Z')
      pair('wing1_*','M20 103L25 103L45 111V135H22Z')
      pair('wing2_*','M45 111L66 122V133L45 135Z')
      pair('wingtip_*','M66 116L73 121L70 136L66 138Z')
      pair('flap_*','M22 135H45V146L34 151L22 146Z')
      pair('aileron_*','M45 135L66 133V138L45 146Z')
      pair('elevator_*','M21 155L46 177L47 190L29 193L19 184Z')
      add('tail','M-9 146H9L3 196H-3Z')
      add('fuselage_R','M-13 109H13L8 161H-8Z')
      add(model,'M-13 86H13L15 127L0 142L-15 127Z')
      pair('gearbay_*','M11 95L24 100L23 145L10 139Z')
      pair('intake_*','M9 68L18 73L20 95L8 106Z')
      pair('engine_*',pod(13,126,8,43))
      pair('nozzle_*','M6 169H20L16 186H10Z')
      pair('tail_*','M19 130L25 145L24 182L18 191Z')
      add('fuselage_F','M-8 25H8L12 66V93L0 102L-12 93V66Z')
      add('nose','M0 3Q5 12 8 25H-8Q-5 12 0 3Z')
      add('cockpit','M0 26Q9 37 6 56L0 63L-6 56Q-9 37 0 26Z')
      break
    case 'UCAV1':
      pair('canard_*','M7 9L32 28L29 32L9 28Z')
      pair('wingRoot_*','M12 58L28 95L32 154L17 179L9 145Z')
      pair('wing_*','M28 95L65 124L61 137L30 133Z')
      pair('aileron_*','M30 133L61 137L58 143L32 154Z')
      add('tail','M-17 132H17V172L10 193L0 197L-10 193L-17 172Z')
      pair('vstab_*','M9 138L20 153L16 177L9 165Z')
      add(model,'M-12 26H12L16 63L11 144H-11L-16 63Z')
      add('nose','M0 3L9 10L12 35L6 61H-6L-12 35L-9 10Z')
      break
    case 'UFO':
      pair('wing_*','M20 91L42 75L46 21A92 92 0 0 1 21 190Z')
      pair('intake_*','M35 54L45 38L55 125L41 161L32 132Z')
      pair('fin_*','M18 27L26 10L32 63L27 101L16 77Z')
      add(model,'M-16 61H16L26 115L21 190Q0 196 -21 190L-26 115Z')
      add('cockpit_F',pod(0,28,13,59))
      add('engine',disk(0,146,21))
      break
    case 'AttackHelo1':
      add('tail_F','M-11 96H11L5 133H-5Z')
      add('tail_R','M-5 133H5L7 179H-7Z')
      pair('elevator_*','M3 176L30 182V192H3Z')
      add('tailrotor',disk(0,173,7))
      add('tailfin','M0 159L4 174L0 197L-4 174Z')
      pair('wing_*','M12 53L23 66L38 68V82L22 84L13 97Z')
      pair('weaponbay_*',pod(28,67,5,14))
      pair('wingtip_*','M38 68L43 71V79L38 82Z')
      pair('shoulder_*','M7 17L16 44V62L9 66Z')
      add(model,'M-11 55H11L13 87L9 107H-9L-13 87Z')
      pair('intake_*','M8 50L16 45L17 61L10 68Z')
      pair('engine_*',pod(13,63,5,37))
      pair('exhaust_*','M8 95L16 97L13 107L6 104Z')
      add('turretMount',disk(0,6,4))
      add('nose','M-8 18Q0 -6 8 18Z')
      add('canopyframe','M-8 18H8L10 54L0 61L-10 54Z')
      add('cockpit_F',pod(0,18,6,14))
      add('cockpit_R',pod(0,32,6,19))
      add('rotorhub',disk(0,75,11))
      break
    case 'UtilityHelo1':
      pair('hstab_*','M14 163L43 173V189H15Z')
      pair('vstab_*',pod(43,168,2,20))
      pair('rudder_*','M41 188H45L44 197H42Z')
      add('tail','M-18 156H18L16 192H-16Z')
      add('ramp','M-9 164H9V188H-9Z')
      pair('fuselage_RR*',pod(12,160,4,36))
      pair('fuselage_R*','M11 123L22 119L17 166H10Z')
      pair('sponson_*',pod(20,107,4,25))
      pair('fuselage_*',pod(16,72,5,53))
      pair('fuselage_F*','M10 24L16 31L19 74L10 82Z')
      add('fuselage_F floor_F','M-12 24H12V81H-12Z')
      add('nose','M-13 17L-7 4H7L13 17Z')
      add('cockpit','M-13 17H13L16 32L0 29L-16 32Z')
      add('fuelTank_F',pod(0,46,8,21))
      add('fuselage_R floor_R','M-14 122H14L11 167H-11Z')
      add('exhaust','M-9 132H9L7 160H-7Z')
      pair('intake_*','M7 66L19 74L21 86L8 81Z')
      pair('engine_*',pod(15,81,6,46))
      add(model,pod(0,77,13,49))
      add('hub_L hub_U',disk(0,94,10))
      break
    case 'QuadVTOL1':
      for(const [side,y,x] of [['F',58,55],['R',135,70]] as const){
        pair('wing1_'+side+'*',poly([9,y-14],[28,y],[28,y+19],[12,y+32]))
        pair('wing2_'+side+'*',poly([28,y],[x,y],[x,y+10],[28,y+15]))
        pair('flap_'+side+'*',poly([28,y+15],[x,y+10],[x,y+14],[28,y+24]))
        pair('engine_'+side+'*',pod(x,y-15,7,43))
        pair('hub_'+side+'*',disk(x,y-6,5))
        add('gearbox_'+side,pod(0,y-4,14,31))
      }
      pair('wall_* cheek_*',pod(12,47,6,60))
      pair('wall_R* sponson_*',pod(13,101,5,37))
      pair('vstab_* rudder_*','M26 150L35 155L34 189L29 178Z')
      add('tail ramp','M-15 165H15L10 198H-10Z')
      add(model+' floor',pod(0,86,14,50))
      add('roof_F floor_FF floorFront','M-9 16H9L17 48L12 60H-12L-17 48Z')
      add('nose','M-9 16Q0 -8 9 16Z')
      add('cockpit',pod(0,16,9,24))
      break
    case 'Darkreach':
      pair('wing1a_*','M29 59L45 72L66 85V102L38 92Z')
      pair('wing1b_*','M38 92L66 102V132H38Z')
      pair('wing2_*','M66 85L92 102V131L66 132Z')
      pair('wingtip_*','M92 102L94 98L99 117V136L92 131Z')
      pair('flap_*','M38 132H66V140L40 144Z')
      pair('aileron_*','M66 132L92 131L90 136L66 140Z')
      pair('nacelle_*','M22 66L31 55L40 73V95L22 99Z')
      pair('gearbay_*','M28 88H41V142L26 134Z')
      pair('engine_*','M12 69L28 74V124L24 133H12Z')
      pair('intake_*','M12 49L28 60L26 81L11 78Z')
      pair('nozzle_*','M10 123H24L22 148H12Z')
      add('fuselage_F','M-13 45H13L18 61L16 91H-16L-18 61Z')
      add('nose','M-14 48Q-12 22 0 21Q12 22 14 48Z')
      add('cockpit',pod(0,31,8,18))
      add(model,'M-16 86H16L13 116H-13Z')
      add('fuselage_R','M-13 116H13L10 138H-10Z')
      add('hstab','M-11 134H11L19 151H-19Z')
      add('tail','M-11 146H11L8 169H-8Z')
      pair('vstab1_*','M29 116L41 129L38 157H29Z')
      pair('vstab2_*','M23 108L29 125V157L20 153Z')
      pair('rudder_*','M20 153L29 157H38L36 166H24Z')
      break
    case 'FastBomber1':
      wing([25,95,96,130,127,139],['wingroot_*','wing1_*','wing2_*'],'flap_*','aileron_*')
      pair('wingtip_*','M95 127L99 129V140L95 139Z')
      pair('cheek_F*','M4 33L29 95L12 99Z')
      pair('intake_*','M9 56L22 89L10 94Z')
      pair('cheek_R* gearbay_*','M9 91L29 94L28 129L9 140Z')
      add(model,'M-11 91H11L9 133H-9Z')
      add('fuselage_R','M-12 129H12L9 162H-9Z')
      add('tail','M-10 153H10V172L0 178L-10 172Z')
      pair('elevator_*','M9 129H28V159L9 173Z')
      pair('engines_*',pod(18,94,9,36))
      pair('nozzles_*','M10 130H26L27 142L18 136L10 147Z')
      pair('rudder_*','M10 143L28 153V159L10 171Z')
      add('fuselage_F','M-9 57H9L12 94L0 101L-12 94Z')
      add('fuselage_FF','M-5 36H5L10 59H-10Z')
      add('nose','M0 22L5 36H-5Z')
      add('cockpit',pod(0,41,6,22))
      break
    case 'CargoJet1':
      wing([11,94,74,108,133,141],['wingroot_*','wing1_*','wing2_*','wing3_*'],'flap_*','aileron_*')
      pair('wingtip_*','M94 133L99 138V144L94 141Z')
      for(const [i,x] of [-47,-32,32,47].entries()){
        const y=Math.abs(x)===32?73:83
        add('engine'+(i+1),pod(x,y,5,15)+'M'+(x-2)+' '+(y+14)+'h4v13h-4Z')
      }
      pair('tailboom1_*','M8 93L20 88L18 137L9 140Z')
      pair('tailboom2_*','M9 140L18 137L17 161L11 164Z')
      pair('elevator_*','M16 139L36 157L38 166L16 158Z')
      pair('vstab_*','M13 123L18 135L19 157H14Z')
      pair('rudder_*','M14 157H19L18 166H15Z')
      pair('sponson_*',pod(11,80,5,36))
      pair('cheek_*','M9 60L15 73L26 85L11 93Z')
      add('tail ramp','M-10 116H10L5 151H-5Z')
      add(model+' floor','M-10 86H10V122H-10Z')
      add('roof_F floor_F','M-10 56H10V86H-10Z')
      add('fuselage_FF floor_FF','M-8 40H8L10 56H-10Z')
      add('cockpit cockpitFloor','M-5 33H5L8 40L0 44L-8 40Z')
      add('nose','M-5 33Q0 23 5 33Z')
      break
    case 'CAS1':
      wing([10,95,81,116,94,113],['wing1_*','wing2_*','wing3_*'],'flap_*','aileron_*')
      pair('wingtip_*','M95 94H98V113H95Z')
      pair('engineMount_*',pod(24,74,7,62))
      pair('engine_*',pod(24,100,7,43))
      pair('hub_*',disk(24,104,4))
      add('tail','M-5 128H5L3 183H-3Z')
      pair('hstab_*','M3 159H28L39 168V178H3Z')
      pair('elevator_*','M3 178H39V185H3Z')
      pair('vstab_* rudder_*',pod(26,158,3,28))
      add('fuselage_R','M-13 101H13L7 146H-7Z')
      add(model,pod(0,74,11,45))
      add('fuselage_F','M-9 51H9L16 86H-16Z')
      add('canopyFrame','M-7 25H7L10 66L0 78L-10 66Z')
      add('cockpit',pod(0,30,7,34))
      add('nose','M-7 25Q0 -3 7 25Z')
      break
    case 'trainer':
      pair('wingroot1_*','M11 57L28 68L30 84L24 112L12 96Z')
      pair('wingroot2_*','M13 96L28 102V139L17 146Z')
      wing([28,87,84,139,107,128],['wing1_*','wing2_*'],'flap_*','aileron_*')
      pair('wingtip_*','M87 107L90 105V129L87 128Z')
      pair('hstab_*','M18 154L57 174V181L19 178Z')
      pair('elevator_*','M19 178L57 181V187L25 193Z')
      pair('vstab1_* vstab2_*','M22 143L31 169L26 188L20 180Z')
      pair('rudder_*','M21 176L26 183L23 197L18 188Z')
      add('tail','M-14 156H14L6 192H-6Z')
      add('fuselage_R','M-15 106H15L9 160H-9Z')
      pair('engine_*',pod(17,97,8,61))
      pair('nozzle_*','M11 158H23L20 178H10Z')
      pair('intake_*','M10 58L26 69L22 96H10Z')
      add(model,'M-10 33H10L15 65L12 115L0 129L-12 115L-15 65Z')
      add('nose','M0 3Q7 7 10 33H-10Q-7 7 0 3Z')
      add('cockpit_F',pod(0,21,8,24))
      add('cockpit_R',pod(0,45,9,26))
      break
    case 'VTOLTrainer1':
      pair('wingroot_F*','M9 50L18 74L25 95L13 110Z')
      pair('wingroot_R*','M13 110L25 95L23 137L10 151Z')
      wing([24,69,95,136,120,134],['wing1_*','wing2_*'],'flap_*','aileron_*')
      pair('wingtip_*','M69 120L72 111V136L69 134Z')
      pair('elevator_*','M5 168L31 182V196L3 193Z')
      add('tail','M-13 139H13L6 182H-6Z')
      add('fuselage_R','M-15 106H15L10 152H-10Z')
      pair('intake_*','M11 61L18 55L16 94L11 96Z')
      add(model,'M-7 24H7L14 78L13 116L0 127L-13 116L-14 78Z')
      add('nose','M0 3L7 24H-7Z')
      add('cockpit_F',pod(0,24,7,23))
      add('cockpit_R',pod(0,47,8,25))
      add('nozzle_main',pod(0,139,7,35))
      add('vstab1 vstab2 rudder','M0 148L4 165L0 198L-4 165Z')
      break
    case 'COIN':
      wing([10,94,73,110,65,99],['wing1_*','wing2_*','wing3_*'],'flap_*','aileron_*')
      pair('wingtip_*','M94 65H99V84L94 90Z')
      pair('pylon_*',pod(15,61,4,13))
      pair('tailboom_*','M28 102H37L32 186H27Z')
      pair('nacelle_*',pod(33,65,6,45))
      add('hstab','M-30 161H30V174H-30Z')
      add('elevator','M-26 174H26L22 186H-22Z')
      pair('vstab1_* vstab2_* rudder_*',pod(30,155,3,30))
      add(model,pod(0,72,12,41))
      add('intake',pod(0,86,6,16))
      add('propHub','M-20 111H-4L0 108L4 111H20V114H5L0 130L-5 114H-20Z')
      add('fuselage','M-7 26H7L9 68L16 75H-16L-9 68Z')
      add('nose','M-7 26V16Q0 2 7 16V26Z')
      add('cockpit_F',pod(0,23,6,18))
      add('cockpit_R',pod(0,41,7,24))
      break
    case 'EW1':
      pair('wing1a_*','M14 57L26 63L30 81L12 92Z')
      pair('wing1b_*','M12 92L30 81L29 120L17 128Z')
      pair('wing2_*','M30 81L57 97V111L30 103Z')
      pair('wing3_*','M57 97L83 112V119L57 111Z')
      pair('wingtip_*','M83 108H87L89 118L87 138H83Z')
      pair('flap_*','M30 103L57 111V121L29 115Z')
      pair('aileron_*','M57 111L83 119V128L57 121Z')
      pair('hstab_*','M9 156L37 167L39 181L8 178Z')
      pair('elevator_*','M8 178L39 181V191L10 189Z')
      pair('vstab_*','M32 172L39 162L43 171V187L32 184Z')
      pair('rudder_*','M32 184L43 187V193L32 195Z')
      add('tail','M-12 154H12L8 188H-8Z')
      add('fuselage_R','M-12 113H12L11 158H-11Z')
      pair('fuselage_R*','M8 117H22L13 158L9 156Z')
      add(model,'M-15 81H15L12 125H-12Z')
      pair('engine_*',pod(18,76,10,51))
      pair('intake_*','M10 46L19 50L23 77L10 86Z')
      pair('cheek_*','M11 21L15 20L19 57L9 54Z')
      add('fuselage_F','M-11 45H11L14 87H-14Z')
      add('intake_F',pod(0,56,8,20))
      add('nose','M-15 21L-14 9L0 5L14 9L15 21Z')
      add('cockpit_R',pod(0,36,10,17))
      add('cockpit_F',pod(0,18,9,18))
      break
    default:return null
  }
  return regions
}
