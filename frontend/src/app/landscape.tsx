// Midpoint displacement keeps the skyline identical across server and client renders.
function ridge(heights: number[], layer: number) {
  let seed = 37 + layer;
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  function edge(x: number, y: number, width: number, end: number): string {
    if (width <= 1) return `L${x} ${Math.round(y)}`;
    const middle = (y + end) / 2 + (random() - .5) * width ** .78;
    return edge(x,y,width/2,middle) + edge(x+width/2,middle,width/2,end);
  }
  return "M0 900" + heights.slice(1).map((end,i) =>
    edge(128*i, heights[i],128,end)).join("") + `L1536 ${heights.at(-1)}V900Z`;
}

const layers = [
  [441,480,407,508,472,523,555,525,483,422,475,362,411],
  [467,531,510,554,607,563,627,592,538,514,475,534,455],
  [537,579,645,609,677,680,655,679,605,594,555,487,504],
  [608,667,689,736,714,742,751,699,702,642,631,605,558],
  [682,728,771,802,811,786,811,775,752,746,707,660,642],
  [760,790,834,859,884,920,916,871,855,813,809,734,712],
].map(ridge);

export default function Landscape() {
  return <div className="scene" aria-hidden="true">
    <div className="sun"/>
    <svg viewBox="0 0 1536 900" preserveAspectRatio="none">
      {layers.map((d,i)=><path key={i} d={d} fill={`var(--ridge${i})`}/>)}
      <g fill="currentColor">
        {["286 257 1","337 232 .67","365 261 .5","235 285 .48","318 293 .6"].map(item=>{
          const [x,y,s]=item.split(" ");
          return <path key={item} transform={`translate(${x} ${y}) scale(${s}) rotate(-12)`} d="M0 0Q10 0 15 6Q22 0 31 3Q21 4 15 10Q10 4 0 0"/>;
        })}
      </g>
    </svg>
  </div>;
}
