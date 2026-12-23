import {parseJsonl} from './parseSession';
import type {ParsedSession} from './types';

/** Sample route near Islamabad — same schema as mobile JSONL exports. */
const DEMO_JSONL = `{"sessionId":"demo-session-001","startedAtMs":1734920400000,"endedAtMs":1734920460000}
{"timeMs":1734920400000,"latitude":33.684420,"longitude":73.047900,"altitude":541.2,"speed":0,"accelerometer":[0.02,-0.01,9.81],"gyroscope":[0.001,0.002,-0.001],"magnetometer":[22.1,-4.2,38.0]}
{"timeMs":1734920401000,"latitude":33.684580,"longitude":73.048120,"altitude":541.5,"speed":4.2,"accelerometer":[0.15,0.08,9.79],"gyroscope":[0.012,0.005,-0.008],"magnetometer":[22.0,-4.0,38.2]}
{"timeMs":1734920402000,"latitude":33.684820,"longitude":73.048450,"altitude":542.0,"speed":8.5,"accelerometer":[0.22,0.12,9.77],"gyroscope":[0.018,0.009,-0.012],"magnetometer":[21.9,-3.9,38.1]}
{"timeMs":1734920403000,"latitude":33.685100,"longitude":73.048820,"altitude":542.8,"speed":11.0,"accelerometer":[0.18,0.10,9.78],"gyroscope":[0.014,0.007,-0.010],"magnetometer":[21.8,-4.1,37.9]}
{"timeMs":1734920404000,"latitude":33.685420,"longitude":73.049200,"altitude":543.5,"speed":12.5,"accelerometer":[0.12,0.06,9.80],"gyroscope":[0.008,0.004,-0.006],"magnetometer":[22.2,-4.3,38.0]}
{"timeMs":1734920405000,"latitude":33.685780,"longitude":73.049580,"altitude":544.0,"speed":13.1,"accelerometer":[0.08,0.04,9.81],"gyroscope":[0.005,0.003,-0.004],"magnetometer":[22.1,-4.2,38.1]}
{"timeMs":1734920406000,"latitude":33.686150,"longitude":73.049950,"altitude":544.5,"speed":12.8,"accelerometer":[0.10,0.05,9.80],"gyroscope":[0.006,0.003,-0.005],"magnetometer":[22.0,-4.0,38.2]}
`;

export function getDemoSession(): ParsedSession {
  const parsed = parseJsonl(DEMO_JSONL, 'demo-export.jsonl');
  parsed.meta.sessionId = 'demo-session-001';
  return parsed;
}