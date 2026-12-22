/* Pay ranges, as people enter and read them. */
export interface Pay { min: number; max?: number; period: "hour" | "year" }
export const payProblem = (p: Pay) => (p.max && p.min > p.max ? "The second number needs to be higher than the first." : undefined);
export const payText = (p: Pay) => {
  const n = (x: number) => `$${x.toLocaleString("en-US")}`;
  const per = p.period === "hour" ? "an hour" : "a year";
  return p.min && p.max ? `${n(p.min)}–${n(p.max)} ${per}` : p.min ? `${n(p.min)} ${per} or more` : p.max ? `Up to ${n(p.max)} ${per}` : "";
};
