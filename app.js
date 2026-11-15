const grid = document.getElementById("grid");
const photoCount = document.getElementById("photoCount");
const lightbox = document.getElementById("lightbox");
const lbImage = document.getElementById("lbImage");
const lbCaption = document.getElementById("lbCaption");

let photos = [];
let index = 0;

async function loadAlbum() {
  const res = await fetch("./photos.json");
  const data = await res.json();
  photos = data.photos || [];
  photoCount.textContent = `${photos.length} photos`;

  const frag = document.createDocumentFragment();
  photos.forEach((photo, i) => {
    const btn = document.createElement("button");
    btn.className = "shot";
    btn.type = "button";
    btn.setAttribute("aria-label", `Open ${photo.name}`);
    btn.dataset.index = String(i);

    const img = document.createElement("img");
    img.src = photo.thumb;
    img.alt = `Volleybros Final Tournament — ${photo.name.replace(".jpg", "")}`;
    img.loading = "lazy";
    img.decoding = "async";

    btn.appendChild(img);
    btn.addEventListener("click", () => openLightbox(i));
    frag.appendChild(btn);
  });
  grid.appendChild(frag);

  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add("is-in");
          observer.unobserve(entry.target);
        }
      });
    },
    { rootMargin: "40px 0px", threshold: 0.08 }
  );

  grid.querySelectorAll(".shot").forEach((el, i) => {
    el.style.transitionDelay = `${(i % 9) * 40}ms`;
    observer.observe(el);
  });
}

function openLightbox(i) {
  index = i;
  const photo = photos[index];
  if (!photo) return;
  lbImage.src = photo.full;
  lbImage.alt = photo.name;
  lbCaption.textContent = `${index + 1} / ${photos.length}`;
  lightbox.hidden = false;
  document.body.style.overflow = "hidden";
}

function closeLightbox() {
  lightbox.hidden = true;
  lbImage.removeAttribute("src");
  document.body.style.overflow = "";
}

function step(delta) {
  if (!photos.length) return;
  index = (index + delta + photos.length) % photos.length;
  openLightbox(index);
}

lightbox.querySelector(".lb-close").addEventListener("click", closeLightbox);
lightbox.querySelector(".prev").addEventListener("click", () => step(-1));
lightbox.querySelector(".next").addEventListener("click", () => step(1));
lightbox.addEventListener("click", (e) => {
  if (e.target === lightbox) closeLightbox();
});

window.addEventListener("keydown", (e) => {
  if (lightbox.hidden) return;
  if (e.key === "Escape") closeLightbox();
  if (e.key === "ArrowLeft") step(-1);
  if (e.key === "ArrowRight") step(1);
});

loadAlbum().catch((err) => {
  console.error(err);
  photoCount.textContent = "Could not load album";
});
