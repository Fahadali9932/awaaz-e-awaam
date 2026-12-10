import {afterEach,describe,it,expect,vi} from 'vitest';
import {readBestLocation,locationLabel} from '../features/department/components/v19/work/workLocation';
const original=Object.getOwnPropertyDescriptor(navigator,'geolocation');
afterEach(()=>{vi.useRealTimers();if(original)Object.defineProperty(navigator,'geolocation',original);else Reflect.deleteProperty(navigator,'geolocation');});
describe('Officer GPS accuracy',()=>{
 it('keeps improving a low-accuracy reading and clears the watch after a reliable fix',()=>{
  let sample!:PositionCallback;const clearWatch=vi.fn();
  Object.defineProperty(navigator,'geolocation',{configurable:true,value:{watchPosition:(s:PositionCallback)=>{sample=s;return 17;},clearWatch}});
  const result=vi.fn(),error=vi.fn();readBestLocation(result,error);
  const fix=(accuracy:number,timestamp=Date.now())=>sample({coords:{latitude:24.86,longitude:67.01,accuracy},timestamp} as GeolocationPosition);
  fix(126);fix(5,Date.now()-60000);expect(result).not.toHaveBeenCalled();fix(18);expect(result).toHaveBeenCalledWith(expect.objectContaining({accuracy:18}));expect(clearWatch).toHaveBeenCalledWith(17);expect(error).not.toHaveBeenCalled();
 });
 it('keeps the best fresh uncertain reading through the full adaptive window',()=>{
  vi.useFakeTimers();let sample!:PositionCallback;const clearWatch=vi.fn();
  Object.defineProperty(navigator,'geolocation',{configurable:true,value:{watchPosition:(s:PositionCallback)=>{sample=s;return 9;},clearWatch}});
  const result=vi.fn();readBestLocation(result,vi.fn());
  for(const accuracy of [126,62,85])sample({coords:{latitude:24.86,longitude:67.01,accuracy},timestamp:Date.now()} as GeolocationPosition);
  vi.advanceTimersByTime(14999);expect(result).not.toHaveBeenCalled();vi.advanceTimersByTime(1);expect(result).toHaveBeenCalledWith(expect.objectContaining({accuracy:62}));expect(clearWatch).toHaveBeenCalledWith(9);
  expect(result.mock.calls[0][0].samples).toHaveLength(1); // duplicate timestamps do not count as multiple fixes
  expect(locationLabel(false)).toBe('Not verified');
  expect(locationLabel(true)).toBe('Verified');
 });
 it('collects distinct fresh timestamps without averaging reported uncertainty',()=>{
  vi.useFakeTimers();let sample!:PositionCallback;
  Object.defineProperty(navigator,'geolocation',{configurable:true,value:{watchPosition:(s:PositionCallback)=>{sample=s;return 7;},clearWatch:vi.fn()}});
  const result=vi.fn();readBestLocation(result,vi.fn());
  for(const accuracy of [124,116,141]){sample({coords:{latitude:24.86,longitude:67.01,accuracy},timestamp:Date.now()} as GeolocationPosition);vi.advanceTimersByTime(2000);}
  vi.advanceTimersByTime(9000);expect(result).toHaveBeenCalledWith(expect.objectContaining({accuracy:116,samples:expect.arrayContaining([expect.objectContaining({accuracy:124}),expect.objectContaining({accuracy:116}),expect.objectContaining({accuracy:141})])}));
 });
 it('ends the location acquisition after fifteen seconds if no valid reading arrives',()=>{
  vi.useFakeTimers();const clearWatch=vi.fn();
  Object.defineProperty(navigator,'geolocation',{configurable:true,value:{watchPosition:()=>27,clearWatch}});
  const result=vi.fn(),error=vi.fn();readBestLocation(result,error);
  vi.advanceTimersByTime(14999);expect(error).not.toHaveBeenCalled();vi.advanceTimersByTime(1);expect(error).toHaveBeenCalledTimes(1);expect(result).not.toHaveBeenCalled();expect(clearWatch).toHaveBeenCalledWith(27);
 });
});