/*
 * Loads the ONLYOFFICE plugin SDK from the official CDN, or the local mock
 * when the panel is opened in the browser test harness (?harness=1).
 */
(function (doc) {
  "use strict";
  var harness = /[?&]harness=1(?:&|$)/.test(doc.location.search);
  var src = "https://onlyoffice.github.io/sdkjs-plugins/v1/plugins.js";

  if (harness) {
    var current = doc.currentScript;
    src = current
      ? new URL("../dev/mock-sdk.js", current.src).href
      : "dev/mock-sdk.js";
  }

  doc.write('<script src="' + src + '"><\/script>');
})(document);
