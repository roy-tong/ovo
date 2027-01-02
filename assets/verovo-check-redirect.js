(function () {
  "use strict";
  var script = document.currentScript;
  var target = (script && script.getAttribute("data-target")) || "../checkup/";
  var suffix = (window.location.search || "") + (window.location.hash || "");
  window.location.replace(target + suffix);
})();
