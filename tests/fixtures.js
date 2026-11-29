import { createTrack } from "../js/model/track.js";

// NOT in alphabetical order on purpose, otherwise the BST built from it would be a straight line
export function sampleTracks() {
  return [
    createTrack({ title: "Midnight City", artist: "M83" }),
    createTrack({ title: "Blinding Lights", artist: "The Weeknd" }),
    createTrack({ title: "Redbone", artist: "Childish Gambino" }),
    createTrack({ title: "Electric Feel", artist: "MGMT" }),
    createTrack({ title: "Something About Us", artist: "Daft Punk" }),
    createTrack({ title: "Árabe", artist: "Café Tacvba" }), // accent → tests normalize()
    createTrack({ title: "Intro", artist: "The xx" }),
    createTrack({ title: "Intro", artist: "M83" }), // same title, different artist
  ];
}

export const songA = createTrack({ title: "Nights", artist: "Frank Ocean" });
export const songB = createTrack({ title: "Kids", artist: "MGMT" });
