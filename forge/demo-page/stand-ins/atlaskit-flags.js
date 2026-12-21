// Stands in for Atlassian's feature flags, which are all off outside Atlassian, and for the client that reads them.
export const fg = () => false;
export const getBooleanFF = () => false;
export const setBooleanFeatureFlagResolver = () => {};
const gates = {
  checkGate: () => false,
  initializeCompleted: () => false,
  getExperiment: () => ({ get: (_name, fallback) => fallback }),
  getExperimentValue: (_experiment, _name, fallback) => fallback,
};
export default gates;
