/**
 * Joins the request handler to the one warning dialog in the app. Every screen that
 * prescribes gets the same question without knowing about it.
 */
let showDialog = null;

export const registerDrugWarningDialog = (show) => {
  showDialog = show;
  return () => {
    if (showDialog === show) showDialog = null;
  };
};

/** Resolves with the reason for going ahead, or null when the prescriber goes back. */
export const askAboutDrugWarnings = (warnings) =>
  showDialog ? new Promise((resolve) => showDialog({ warnings, resolve })) : Promise.resolve(null);
