const ids = [
 ['two',5,5,7027,'Two-hand finish','As Lanwell brings the ball down to the rim, his elbow travels with it.'],
 ['one',4,16,4050,'One-hand finish','Watch the white wrist tape on Barkin’s raised arm from the last grip through the swing.'],
 ['mill',4,8,11397,'Windmill from the front','Marford is 187 cm tall. Watch his elbow over the headband as he takes the ring.'],
 ['sideOne',1,19,447,'One hand in profile','Halkin swings the elbow forward as the arm extends. His head stays clear of the wrist.',true],
 ['side',1,54,13891,'Two hands in profile','Follow Kelridge’s hands on the rise and his shoulders as he swings underneath.'],
 ['sideMill',1,9,6098,'Windmill in profile','Watch Dunling take the ring. Check that the near arm is still visible past the hair.',true],
 ['tall',5,43,1915,'The centre’s windmill','Torkin is 207 cm tall. Follow his grip across the top of the hair as the wrist comes through.'],
 ['miss',5,32,7322,'Miss in profile','Fenmore’s hand leaves the ball and comes down. He never takes the ring.',true],
 ['reverse2',4,8,8298,'Reverse grip','Watch the shoulders turn and the near elbow appear as Marford swings back to the camera.'],
 ['awaymiss',5,43,5063,'Miss from behind','Compare Torkin’s open hands and landing after the miss. The ball comes away from the basket.'],
 ['deflect',5,54,9222,'Lob against a block','Follow Kelridge as the defender gets a hand on the ball. The deflection time stays the same.'],
 ['attempt',5,40,9605,'Contested layup','Watch Pelley meet the block. The ball comes away at the same instant.'],
 ['stop',1,19,6378,'Rejected at the rim','Halkin and the defender reach at the same moment on both sides. Check the follow-through.',true]
]
export const notes=Object.fromEntries(ids.map(([id,s,n,t,title,note])=>[id,[title,note]]))
export const plays=ids.map(([id,seed,num,t,title,note,red])=>[id,seed,num,t-42,t+12,[-4,-3,-2,-1,-.667,-.333,0,.333,.667,1,2,3,4,5].map(d=>+(t+d).toFixed(3)),t-5,t+6,...(red?['red','blue']:['big-prawns','blowflies'])])
