/* BioPortal site interactions */

(function () {
  const body = document.body;
  const menuButton = document.querySelector(".menu-toggle");
  const nav = document.querySelector(".site-nav");
  const navLinks = document.querySelectorAll(".site-nav a");
  const modal = document.getElementById("ack-modal");
  const modalImage = document.getElementById("ack-image");
  const modalClose = document.querySelector(".modal-close");
  const publicationButtons = document.querySelectorAll(
    ".publication-card[data-ack]",
  );
  const contactForm = document.querySelector(".contact-form");
  const formStatus = document.querySelector(".form-status");
  const year = document.getElementById("year");

  const workshopCarousel = document.querySelector(".workshop-carousel");

  if (workshopCarousel) {
    const track = workshopCarousel.querySelector(".workshop-carousel-track");
    const slides = Array.from(track.querySelectorAll("img"));
    const prevButton = workshopCarousel.querySelector(
      ".workshop-carousel-button.prev",
    );
    const nextButton = workshopCarousel.querySelector(
      ".workshop-carousel-button.next",
    );
    const dots = Array.from(
      workshopCarousel.querySelectorAll(".workshop-carousel-dots button"),
    );

    let currentSlide = 0;

    function goToSlide(index) {
      currentSlide = (index + slides.length) % slides.length;

      track.scrollTo({
        left: track.clientWidth * currentSlide,
        behavior: "smooth",
      });

      dots.forEach(function (dot, dotIndex) {
        dot.classList.toggle("active", dotIndex === currentSlide);
      });
    }

    if (prevButton) {
      prevButton.addEventListener("click", function () {
        goToSlide(currentSlide - 1);
      });
    }

    if (nextButton) {
      nextButton.addEventListener("click", function () {
        goToSlide(currentSlide + 1);
      });
    }

    dots.forEach(function (dot, index) {
      dot.addEventListener("click", function () {
        goToSlide(index);
      });
    });

    track.addEventListener("scroll", function () {
      const index = Math.round(track.scrollLeft / track.clientWidth);

      if (index !== currentSlide && index >= 0 && index < slides.length) {
        currentSlide = index;

        dots.forEach(function (dot, dotIndex) {
          dot.classList.toggle("active", dotIndex === currentSlide);
        });
      }
    });
  }

  window.addEventListener("load", function () {
    body.classList.remove("is-preload");
  });

  if (year) {
    year.textContent = new Date().getFullYear();
  }

  function closeNav() {
    if (!menuButton || !nav) return;
    menuButton.setAttribute("aria-expanded", "false");
    nav.classList.remove("open");
    body.classList.remove("nav-open");
  }

  if (menuButton && nav) {
    menuButton.addEventListener("click", function () {
      const isOpen = menuButton.getAttribute("aria-expanded") === "true";
      menuButton.setAttribute("aria-expanded", String(!isOpen));
      nav.classList.toggle("open", !isOpen);
      body.classList.toggle("nav-open", !isOpen);
    });

    navLinks.forEach(function (link) {
      link.addEventListener("click", closeNav);
    });

    window.addEventListener("resize", function () {
      if (window.innerWidth > 1024) closeNav();
    });
  }

  const observedSections = Array.from(navLinks)
    .map(function (link) {
      const selector = link.getAttribute("href");
      return selector && selector.startsWith("#")
        ? document.querySelector(selector)
        : null;
    })
    .filter(Boolean);

  if ("IntersectionObserver" in window && observedSections.length) {
    const sectionObserver = new IntersectionObserver(
      function (entries) {
        const visible = entries
          .filter(function (entry) {
            return entry.isIntersecting;
          })
          .sort(function (a, b) {
            return b.intersectionRatio - a.intersectionRatio;
          })[0];

        if (!visible) return;

        navLinks.forEach(function (link) {
          link.classList.toggle(
            "active",
            link.getAttribute("href") === "#" + visible.target.id,
          );
        });
      },
      {
        rootMargin: "-30% 0px -55% 0px",
        threshold: [0.05, 0.25, 0.5],
      },
    );

    observedSections.forEach(function (section) {
      sectionObserver.observe(section);
    });
  }

  function openModal(src) {
    if (!modal || !modalImage || !src) return;
    modalImage.src = src;
    modal.classList.add("active");
    modal.setAttribute("aria-hidden", "false");
    body.classList.add("modal-open");
    if (modalClose) modalClose.focus();
  }

  function closeModal() {
    if (!modal || !modalImage) return;
    modal.classList.remove("active");
    modal.setAttribute("aria-hidden", "true");
    modalImage.src = "";
    body.classList.remove("modal-open");
  }

  publicationButtons.forEach(function (button) {
    button.addEventListener("click", function () {
      openModal(button.getAttribute("data-ack"));
    });
  });

  if (modalClose) {
    modalClose.addEventListener("click", closeModal);
  }

  if (modal) {
    modal.addEventListener("click", function (event) {
      if (event.target === modal) closeModal();
    });
  }

  document.addEventListener("keydown", function (event) {
    if (event.key === "Escape") {
      closeModal();
      closeNav();
    }
  });

  if (contactForm && formStatus) {
    contactForm.addEventListener("submit", async function (event) {
      event.preventDefault();

      if (!contactForm.checkValidity()) {
        contactForm.reportValidity();
        return;
      }

      const submitButton = contactForm.querySelector('button[type="submit"]');
      const originalLabel = submitButton ? submitButton.textContent : "";
      const spanish = document.documentElement.lang === "es";

      formStatus.className = "form-status";
      formStatus.textContent = spanish ? "Enviando…" : "Sending…";

      if (submitButton) {
        submitButton.disabled = true;
        submitButton.textContent = spanish ? "Enviando…" : "Sending…";
      }

      try {
        const response = await fetch(contactForm.action, {
          method: "POST",
          body: new FormData(contactForm),
          headers: { Accept: "application/json" },
        });

        if (!response.ok) throw new Error("Form submission failed");

        contactForm.reset();
        formStatus.classList.add("success");
        formStatus.textContent = spanish
          ? "Mensaje enviado. Te responderemos tan pronto como sea posible."
          : "Message sent. We will get back to you as soon as possible.";
      } catch (error) {
        formStatus.classList.add("error");
        formStatus.textContent = spanish
          ? "No se pudo enviar el mensaje. Inténtalo de nuevo."
          : "The message could not be sent. Please try again.";
      } finally {
        if (submitButton) {
          submitButton.disabled = false;
          submitButton.textContent = originalLabel;
        }
      }
    });
  }
})();
