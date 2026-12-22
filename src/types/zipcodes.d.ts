declare module "zipcodes" {
  export interface ZipPlace { zip: string; latitude: number; longitude: number; city: string; state: string; country: string }
  export function lookup(zip: string): ZipPlace | undefined;
  export function lookupByName(city: string, state: string): ZipPlace[];
  export const states: { normalize(s: string): string };
  const all: { codes: Record<string, ZipPlace>; lookup: typeof lookup; lookupByName: typeof lookupByName; states: typeof states };
  export default all;
}
