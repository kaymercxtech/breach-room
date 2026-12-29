// Original characters made in VRoid Studio, as two still pictures each: mouth shut and mouth open.
export type Who = "naledi" | "sam" | "zanele" | "intruder" | "victor" | "lerato" | "kit" | "johan" | "ayanda";

// The second picture flickers over the first while their line plays.
export default function Face({ who, name, talking }: { who: Who; name: string; talking: boolean }) {
  return (
    <span className={talking ? "face talking" : "face"} role="img" aria-label={`Picture of ${name}`}>
      <img src={`/faces/${who}.webp`} alt="" />
      <img src={`/faces/${who}-talk.webp`} alt="" />
    </span>
  );
}
