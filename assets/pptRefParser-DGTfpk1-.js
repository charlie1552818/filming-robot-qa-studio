import{e as l}from"./index-Cv07B35s.js";/**
 * @license lucide-react v0.511.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const k=[["path",{d:"M3 6h18",key:"d0wm0j"}],["path",{d:"M7 12h10",key:"b7w52i"}],["path",{d:"M10 18h4",key:"1ulq68"}]],m=l("list-filter",k),o={"week1-report.pptx":"第1周汇报PPT","arm-quickstart.pptx":"3D机械臂上手PPT","esp32-env.pdf":"ESP32环境PDF","dingning-report.pdf":"技术路线报告PDF"},f={ch1:"week1-report.pptx",ch2:"arm-quickstart.pptx",ch3:"esp32-env.pdf",ch4:"week1-report.pptx",ch5:"week1-report.pptx",ch6:"dingning-report.pdf"};function x(i,a){const p=[],r=new Set,d=/(week1-report\.pptx|arm-quickstart\.pptx|esp32-env\.pdf|dingning-report\.pdf)(?:\s*(?:S|P)(\d+)(?:[–-](?:S|P)?(\d+))?)?/g;let t;for(;(t=d.exec(i))!==null;){const e=t[1],n=o[e]??e,s=t[2]?parseInt(t[2],10):1,h=t[3]?`~${parseInt(t[3],10)}`:"",c=`${e}:${s}`;r.has(c)||(r.add(c),p.push({docFile:e,slideNum:s,label:t[2]?`${n} 第${s}${h}页`:`${n} 首页`}))}if(p.length===0){const e=f[a]??"week1-report.pptx",n=o[e]??e;p.push({docFile:e,slideNum:1,label:`${n} 第1页`})}return p.slice(0,3)}export{m as L,x as p};
