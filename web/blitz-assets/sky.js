// Draw the skyline and bursts once, keeping the sky stable between rounds.
function drawSky() {
  const canvas = document.querySelector('canvas');
  const g = canvas.getContext('2d');
  const w = innerWidth, h = innerHeight, d = Math.min(devicePixelRatio, 2);
  canvas.width = w*d; canvas.height = h*d;
  g.scale(d,d);
  let seed = 204;
  const rand = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const sky = g.createLinearGradient(0,0,0,h);
  ['#0b0926','#281450','#502175','#e4628e'].forEach((c,i)=>sky.addColorStop([0,.54,.82,1][i],c));
  g.fillStyle = sky; g.fillRect(0,0,w,h);
  for(let i=0;i<240;i++){
    g.fillStyle = 'rgba(255,245,212,'+rand()*.7+')';
    g.fillRect(rand()*w,rand()*h,2,2);
  }
  function burst(x,y,r,color){
    g.save();g.translate(x*w,y*h);
    g.strokeStyle = color; g.lineCap='round';
    for(let j=0;j<68;j++){
      g.rotate(Math.PI/34);
      const length=r*Math.min(w,h)*(.5+rand()*.5);
      g.globalAlpha=.28+rand()*.65;
      g.lineWidth=.6+rand()*1.6;
      g.setLineDash([length*.3,5,2,6,1,5,2,5]);
      g.beginPath();g.moveTo(length*.26,0);g.lineTo(length,0);g.stroke();
    }
    g.restore();
  }
  burst(.055,.22,.23,'#ff739f');burst(.52,.085,.155,'#ffd564');
  burst(.965,.37,.21,'#73faef');burst(.53,.88,.14,'#ffad77');
  for(let layer=0;layer<2;layer++){
    const scale=Math.min(w,h);
    for(let x=0;x<w;){
      const width=(.025+rand()*.06)*scale;
      const ht=(.03+rand()*.10)*(layer?.72:1)*scale;
      const color=layer?'#100e2e':'#311b54';
      g.fillStyle=color;g.fillRect(x,h-ht,width,ht);
      if(rand()>.58){
        g.fillRect(x+width*.23,h-ht-9,width*.54,10);
        g.fillRect(x+width/2,h-ht-24,2,18);
      }
      for(let a=x+5;a<x+width-4;a+=7)for(let b=h-ht+6;b<h;b+=8){
        if(rand()<.62)continue;
        g.fillStyle=rand()>.6?'#ffd37f':'#aa7ed3';
        g.fillRect(a,b,2,3);
      }
      x+=width+1;
    }
  }
}
drawSky();
addEventListener('resize',drawSky);
