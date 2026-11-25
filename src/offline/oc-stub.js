// Stand-in for opencascade.js in the offline file only. The regular build does not use this file.
export default function OpenCascade() {
  return Promise.reject(new Error('CAD import (OpenCascade) is temporarily unavailable in this offline test version. It will return in the regular web version.'));
}
