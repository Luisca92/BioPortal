/* Preserve old shared homepage anchors after the move to separate pages. */
(() => {
  const en = document.documentElement.lang === "en";
  const routes = {
    "#services": en ? "services_en.html" : "servicios.html",
    "#work": en ? "services_en.html#work" : "servicios.html#work",
    "#workshops": en ? "workshop_en.html" : "taller.html",
    "#workshop": en ? "workshop_en.html" : "taller.html",
    "#certificates": en ? "workshop_en.html#certificados" : "taller.html#certificados",
    "#bioindex": en ? "bioindex_en.html" : "bioindex.html",
    "#contact": en ? "contact_en.html" : "contacto.html"
  };
  const follow = () => { if (routes[location.hash]) location.replace(routes[location.hash]); };
  follow();
  window.addEventListener("hashchange", follow);
})();
