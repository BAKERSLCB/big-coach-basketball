import {labSides} from './base/src/match/hoops/sheets';
import {hoopsFactory} from './base/src/match/hoops/sim';
import {Stage} from './base/src/match/hoops/view/stage';
import {Runner} from './base/src/match/core/engine';

const {home,away}=labSides('red','blue');
const r=new Runner(hoopsFactory(home,away),1);
const stage=new Stage(r.cur);
console.log(JSON.stringify({men:r.cur.men.map(m=>m.name),players:stage.men}));
