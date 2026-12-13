import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { MapPin, ArrowUpRight } from 'lucide-react';
import { isValidCoordinate, buildGoogleMapsSearchUrl } from '../services/googleMapsLinks';

/** Read-only incident map. The tile request identifies only our origin, not the
 * private staff URL. Never proxy blocked tiles or spoof a Referer. */
export const StaffIncidentMap: React.FC<{latitude:number;longitude:number;label:string;className?:string}> = ({latitude,longitude,label,className}) => {
  const container = useRef<HTMLDivElement>(null);
  const [failed,setFailed] = useState(false);
  const valid = isValidCoordinate(latitude,longitude);
  const external = buildGoogleMapsSearchUrl(latitude,longitude);
  useEffect(()=>{
    if(!valid || !container.current) return;
    setFailed(false);
    let instance:L.Map|undefined;
    let active=true;
    let timer:number|undefined;
    try {
      instance=L.map(container.current,{scrollWheelZoom:false,zoomControl:true,zoomAnimation:false,fadeAnimation:false,attributionControl:true}).setView([latitude,longitude],16);
      const map=instance;
      const tiles=L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{
        attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>',
        maxZoom:18,referrerPolicy:'strict-origin-when-cross-origin',
      });
      tiles.on('tileerror',()=>{
        if(!active)return;
        setFailed(true);
        if(map.hasLayer(tiles))map.removeLayer(tiles);
      });
      tiles.addTo(map);
      const popup=document.createElement('span');popup.textContent=label;
      L.circleMarker([latitude,longitude],{radius:8,color:'#fff',weight:2,fillColor:'#761d30',fillOpacity:.95}).addTo(map).bindPopup(popup);
      timer=window.setTimeout(()=>{if(active)map.invalidateSize();},80);
    } catch { if(active)setFailed(true); }
    return ()=>{active=false;if(timer!==undefined)window.clearTimeout(timer);instance?.remove();};
  },[latitude,longitude,label,valid]);
  return <div className={['staff-incident-map',className].filter(Boolean).join(' ')}>
    <div ref={container} className="staff-incident-map-canvas" aria-label={valid?`Incident map at ${latitude.toFixed(5)}, ${longitude.toFixed(5)}`:'Incident map unavailable'} aria-hidden={failed||!valid}/>
    {(failed||!valid)&&<div className="staff-incident-map-fallback" role="status"><MapPin size={27} aria-hidden="true"/><strong>{valid?'Map preview temporarily unavailable':'Location unavailable'}</strong>{valid&&<span>Submitted GPS coordinates are still available.</span>}</div>}
    {external&&<a className="staff-incident-map-link" href={external} target="_blank" rel="noopener noreferrer">Open location in Maps <ArrowUpRight size={14} aria-hidden="true"/></a>}
  </div>;
};
