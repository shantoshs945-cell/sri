(function () {
  "use strict";

  const WHATSAPP_NUMBER = "919849665410";
  const STORAGE_REVIEWS_KEY = "sgtt_reviews_v1";
  const STORAGE_BOOKINGS_KEY = "sgtt_bookings_v1";

  const toastEl = document.getElementById("toast");
  let toastTimer = null;

  function showToast(message) {
    toastEl.textContent = message;
    toastEl.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastEl.classList.remove("show");
    }, 3000);
  }

  function escapeHtml(str) {
    const div = document.createElement("div");
    div.textContent = str;
    return div.innerHTML;
  }

  function buildStars(rating) {
    const clamped = Math.max(1, Math.min(5, Number(rating) || 5));
    return "★".repeat(clamped) + "☆".repeat(5 - clamped);
  }

  function saveBooking(entry) {
    try {
      const existing = JSON.parse(localStorage.getItem(STORAGE_BOOKINGS_KEY) || "[]");
      existing.unshift(entry);
      localStorage.setItem(STORAGE_BOOKINGS_KEY, JSON.stringify(existing));
    } catch {
      // ignore storage quota errors
    }
  }

  function formatINR(num) {
    return "₹" + Number(num).toLocaleString("en-IN");
  }

  // ============================
  // 00. MOBILE NAV DRAWER
  // ============================
  const navToggle = document.getElementById("navToggle");
  const navLinks = document.getElementById("navLinks");

  if (navToggle && navLinks) {
    function setMenuOpen(open) {
      navLinks.classList.toggle("is-open", open);
      navToggle.classList.toggle("is-open", open);
      navToggle.setAttribute("aria-expanded", String(open));
    }

    navToggle.addEventListener("click", (event) => {
      event.stopPropagation();
      setMenuOpen(!navLinks.classList.contains("is-open"));
    });

    navLinks.querySelectorAll("a").forEach((link) => {
      link.addEventListener("click", () => setMenuOpen(false));
    });

    document.addEventListener("click", (event) => {
      if (navLinks.classList.contains("is-open") && !event.target.closest(".main-nav")) {
        setMenuOpen(false);
      }
    });

    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && navLinks.classList.contains("is-open")) {
        setMenuOpen(false);
      }
    });
  }

  // ============================
  // 0. HERO BOOKING FORM & OVERVIEW
  // ============================
  const heroBookingForm = document.getElementById("heroBookingForm");
  const heroPickup = document.getElementById("heroPickup");
  const heroDrop = document.getElementById("heroDrop");
  const heroDate = document.getElementById("heroDate");
  const heroTime = document.getElementById("heroTime");
  const heroTripType = document.getElementById("heroTripType");
  const heroVehicle = document.getElementById("heroVehicle");
  const heroPhone = document.getElementById("heroPhone");
  const heroName = document.getElementById("heroName");
  const heroPassengers = document.getElementById("heroPassengers");
  const estimatedFarePill = document.getElementById("estimatedFarePill");

  const today = new Date().toISOString().split("T")[0];
  heroDate.value = today;
  heroDate.min = today;

  function updateHeroFare() {
    const opt = heroVehicle.options[heroVehicle.selectedIndex];
    const rate = Number(opt.dataset.rate) || 14;
    const baseFare = Number(opt.dataset.fare) || 2200;
    const tripMult = heroTripType.value === "Round Trip" ? 1.8 : 1;
    const fare = Math.round(baseFare * tripMult);
    estimatedFarePill.innerHTML = `Estimated Fare: <strong>${formatINR(fare)} (₹${rate}/km)</strong>`;
  }

  heroVehicle.addEventListener("change", updateHeroFare);
  heroTripType.addEventListener("change", updateHeroFare);

  // Sync mini fleet selector cards -> hero form
  document.querySelectorAll(".mini-fleet-item").forEach((btn) => {
    btn.addEventListener("click", () => {
      const targetVehicle = btn.dataset.selectVehicle;
      document.querySelectorAll(".mini-fleet-item").forEach((el) => el.classList.remove("active"));
      btn.classList.add("active");
      heroVehicle.value = targetVehicle;
      updateHeroFare();
      document.getElementById("bookFormSection").scrollIntoView({ behavior: "smooth", block: "center" });
      showToast(`Selected ${targetVehicle}`);
    });
  });

  // Sync service links & checklist items -> hero form Trip Type
  document.querySelectorAll(".checklist-btn, .service-link").forEach((btn) => {
    btn.addEventListener("click", () => {
      const trip = btn.dataset.trip;
      if (trip) {
        heroTripType.value = trip;
        updateHeroFare();
      }
      document.getElementById("bookFormSection").scrollIntoView({ behavior: "smooth", block: "center" });
      heroPickup.focus();
      showToast(`Trip type set to ${trip}`);
    });
  });

  // Sync Popular Routes -> hero form Pickup & Drop
  document.querySelectorAll(".popular-route-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const from = btn.dataset.from;
      const to = btn.dataset.to;
      heroPickup.value = from;
      heroDrop.value = to;
      document.getElementById("bookFormSection").scrollIntoView({ behavior: "smooth", block: "center" });
      showToast(`Route pre-filled: ${from} → ${to}`);
    });
  });

  // ============================
  // 1. GOOGLE MAPS & CITY HUBS
  // ============================
  const HQ_EMBED_URL =
    "https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d201220.4740092551!2d81.75596160551989!3d17.042978562268864!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x3a379f1f577df859%3A0xb87f02ecec7b0c33!2sSri%20GOPI%20Taxi%20Travels!5e1!3m2!1sen!2sin!4v1798686713458!5m2!1sen!2sin";
  const cityPillsContainer = document.getElementById("cityPills");
  const mapLabel = document.getElementById("mapLabel");
  const mapExternalLink = document.getElementById("mapExternalLink");
  const googleMapFrame = document.getElementById("googleMapFrame");
  let activeCity = "Rajanagaram";

  function selectCity(cityName, isHq = false) {
    activeCity = cityName;
    const pills = cityPillsContainer.querySelectorAll(".city-pill");
    pills.forEach((btn) => {
      const btnCity = btn.dataset.city;
      const btnIsHq = btn.dataset.hq === "true";
      const isSelected = btnCity === cityName;
      btn.classList.toggle("active", isSelected);
      btn.textContent = isSelected || btnIsHq ? `${isSelected ? "★ " : ""}${btnCity}` : btnCity;
    });

    const isHeadOffice = isHq || cityName === "Rajanagaram";
    const query = isHeadOffice
      ? "Sri GOPI Taxi Travels, Rajanagaram, Andhra Pradesh"
      : `${cityName}, Andhra Pradesh`;
    const encoded = encodeURIComponent(query);
    mapLabel.textContent = isHeadOffice
      ? "Rajanagaram, Andhra Pradesh (Head Office)"
      : `${cityName}, Andhra Pradesh — Active Service Hub`;
    googleMapFrame.src = isHeadOffice
      ? HQ_EMBED_URL
      : `https://maps.google.com/maps?q=${encoded}&t=&z=11&ie=UTF8&iwloc=&output=embed`;
    mapExternalLink.href = `https://www.google.com/maps/search/?api=1&query=${encoded}`;
  }

  cityPillsContainer.addEventListener("click", (event) => {
    const btn = event.target.closest(".city-pill");
    if (!btn) return;
    selectCity(btn.dataset.city, btn.dataset.hq === "true");
    heroPickup.value = btn.dataset.city;
    showToast(`Map updated to ${btn.dataset.city}, Andhra Pradesh`);
  });

  document.querySelectorAll(".route-card").forEach((card) => {
    card.addEventListener("click", () => {
      const from = card.dataset.from;
      const to = card.dataset.to;
      selectCity(to, false);
      openBookingModal("Sedan (Dzire, Etios)", "₹14/km", from, to);
    });
  });

  // ============================
  // 2. VEHICLE BOOKING MODAL
  // ============================
  const bookingModal = document.getElementById("bookingModal");
  const modalClose = document.getElementById("modalClose");
  const modalVehicleName = document.getElementById("modalVehicleName");
  const modalVehicleRate = document.getElementById("modalVehicleRate");
  const bookingForm = document.getElementById("bookingForm");
  const bookingConfirmation = document.getElementById("bookingConfirmation");
  const bookingIdValue = document.getElementById("bookingIdValue");
  const confirmWaLink = document.getElementById("confirmWaLink");
  const confirmDoneBtn = document.getElementById("confirmDoneBtn");
  const bookPickup = document.getElementById("bookPickup");
  const bookDrop = document.getElementById("bookDrop");
  const bookDate = document.getElementById("bookDate");

  bookDate.value = today;
  bookDate.min = today;

  let selectedVehicle = { name: "Sedan (Dzire, Etios)", rate: "₹14/km" };

  function openBookingModal(vehicleName, vehicleRate, pickup = activeCity, drop = "") {
    selectedVehicle = { name: vehicleName, rate: vehicleRate };
    modalVehicleName.textContent = vehicleName;
    modalVehicleRate.textContent = vehicleRate;
    bookPickup.value = pickup;
    bookDrop.value = drop;
    bookingForm.hidden = false;
    bookingConfirmation.hidden = true;
    bookingModal.hidden = false;
    document.body.style.overflow = "hidden";
  }

  function showConfirmedBookingModal(entry) {
    modalVehicleName.textContent = entry.vehicle;
    modalVehicleRate.textContent = entry.rate;
    bookingIdValue.textContent = entry.id;
    const waText = encodeURIComponent(
      `New Taxi Booking (${entry.id})\nVehicle: ${entry.vehicle} (${entry.rate})\nTrip: ${entry.tripType || "One Way"}\nRoute: ${entry.pickup} → ${entry.drop}\nDate: ${entry.date} ${entry.time || ""}\nPassengers: ${entry.passengers || "-"}\nName: ${entry.name}\nPhone: ${entry.phone}`
    );
    confirmWaLink.href = `https://wa.me/${WHATSAPP_NUMBER}?text=${waText}`;
    bookingForm.hidden = true;
    bookingConfirmation.hidden = false;
    bookingModal.hidden = false;
    document.body.style.overflow = "hidden";
  }

  function closeBookingModal() {
    bookingModal.hidden = true;
    document.body.style.overflow = "";
  }

  heroBookingForm.addEventListener("submit", (event) => {
    event.preventDefault();
    const pickup = heroPickup.value.trim();
    const drop = heroDrop.value.trim();
    const date = heroDate.value;
    const time = heroTime.value;
    const tripType = heroTripType.value;
    const vehicleOpt = heroVehicle.options[heroVehicle.selectedIndex];
    const vehicle = heroVehicle.value;
    const rate = `₹${vehicleOpt.dataset.rate}/km`;
    const phone = heroPhone.value.trim();
    const name = heroName.value.trim() || "Guest Traveler";
    const passengers = heroPassengers.value || "4";

    if (!pickup || !drop || !date || !phone) {
      showToast("Please enter Pickup, Drop, Journey Date, and Mobile Number.");
      return;
    }

    const bookingId = "SGTT-" + Math.floor(100000 + Math.random() * 900000);
    const entry = {
      id: bookingId,
      vehicle,
      rate,
      tripType,
      name,
      phone,
      pickup,
      drop,
      date,
      time,
      passengers,
      status: "New",
    };

    saveBooking(entry);
    showConfirmedBookingModal(entry);
    showToast(`Booking created: ${bookingId}`);
  });

  document.querySelectorAll(".vehicle-card").forEach((card) => {
    const vehicleName = card.dataset.vehicle;
    const rate = card.dataset.rate;
    const pkg = card.dataset.pkg;

    card.querySelector(".btn-book").addEventListener("click", () => {
      openBookingModal(vehicleName, rate, heroPickup.value.trim() || activeCity, heroDrop.value.trim());
    });

    card.querySelector(".btn-wa").addEventListener("click", () => {
      const msg = encodeURIComponent(
        `Hello Sri Gopi Taxi Travels, I would like to book ${vehicleName} (${rate} | ${pkg}) from ${activeCity}.`
      );
      window.open(`https://wa.me/${WHATSAPP_NUMBER}?text=${msg}`, "_blank", "noopener,noreferrer");
    });
  });

  modalClose.addEventListener("click", closeBookingModal);
  confirmDoneBtn.addEventListener("click", closeBookingModal);
  bookingModal.addEventListener("click", (event) => {
    if (event.target === bookingModal) closeBookingModal();
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !bookingModal.hidden) closeBookingModal();
  });

  bookingForm.addEventListener("submit", (event) => {
    event.preventDefault();
    const name = document.getElementById("bookName").value.trim();
    const phone = document.getElementById("bookPhone").value.trim();
    const pickup = bookPickup.value.trim();
    const drop = bookDrop.value.trim();
    const date = bookDate.value;

    if (!name || !phone || !pickup || !drop || !date) {
      showToast("Please fill in all booking details.");
      return;
    }

    const bookingId = "SGTT-" + Math.floor(100000 + Math.random() * 900000);
    const entry = {
      id: bookingId,
      vehicle: selectedVehicle.name,
      rate: selectedVehicle.rate,
      tripType: heroTripType.value,
      name,
      phone,
      pickup,
      drop,
      date,
      status: "New",
    };

    saveBooking(entry);
    showConfirmedBookingModal(entry);
    bookingForm.reset();
    bookDate.value = today;
    showToast(`Booking created: ${bookingId}`);
  });

  // ============================
  // 3. REVIEWS & LOCAL STORAGE
  // ============================
  const testimonialsGrid = document.getElementById("testimonialsGrid");
  const reviewForm = document.getElementById("reviewForm");
  const miniQuote = document.getElementById("miniQuote");
  const miniAuthor = document.getElementById("miniAuthor");
  const miniStars = document.getElementById("miniStars");

  function createReviewCard(review) {
    const initial = (review.name || "T").trim().charAt(0).toUpperCase();
    const article = document.createElement("article");
    article.className = "testimonial-card";
    article.innerHTML = `
      <div>
        <div class="stars" aria-label="${review.rating} out of 5 stars">${buildStars(review.rating)}</div>
        <p class="quote">"${escapeHtml(review.text)}"</p>
      </div>
      <div class="reviewer">
        <div class="avatar-initial">${escapeHtml(initial)}</div>
        <div>
          <div class="reviewer-name">${escapeHtml(review.name)}</div>
          <div class="reviewer-city">${escapeHtml(review.city)}, Andhra Pradesh</div>
        </div>
      </div>
    `;
    return article;
  }

  function loadSavedReviews() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_REVIEWS_KEY) || "[]");
      saved.forEach((review) => {
        testimonialsGrid.appendChild(createReviewCard(review));
      });
    } catch {
      // ignore parse errors
    }
  }

  loadSavedReviews();

  reviewForm.addEventListener("submit", (event) => {
    event.preventDefault();
    const name = document.getElementById("reviewName").value.trim();
    const city = document.getElementById("reviewCity").value.trim();
    const rating = Number(document.getElementById("reviewRating").value) || 5;
    const text = document.getElementById("reviewText").value.trim();

    if (!name || !city || !text) {
      showToast("Please enter your name, city, and review.");
      return;
    }

    const review = { name, city, rating, text };
    testimonialsGrid.appendChild(createReviewCard(review));

    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_REVIEWS_KEY) || "[]");
      saved.push(review);
      localStorage.setItem(STORAGE_REVIEWS_KEY, JSON.stringify(saved));
    } catch {
      // ignore storage errors
    }

    miniQuote.textContent = `"${text}"`;
    miniAuthor.textContent = `- ${name}, ${city}`;
    miniStars.textContent = buildStars(rating);

    reviewForm.reset();
    showToast("Thank you! Your review has been added.");
  });

  // ============================
  // 4. SCROLL TO TOP PILL
  // ============================
  document.getElementById("scrollTopPill").addEventListener("click", () => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  });
})();
