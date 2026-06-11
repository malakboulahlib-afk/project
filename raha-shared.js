
(function initMobileMenu() {
    const hamburger    = document.getElementById('hamburger');
    const mobileDrawer = document.getElementById('mobileDrawer');
    if (!hamburger || !mobileDrawer) return;

    hamburger.addEventListener('click', () => {
        mobileDrawer.classList.toggle('open');
        hamburger.querySelector('i').className =
            mobileDrawer.classList.contains('open') ? 'fas fa-xmark' : 'fas fa-bars';
    });

    document.addEventListener('click', e => {
        if (!hamburger.contains(e.target) && !mobileDrawer.contains(e.target)) {
            mobileDrawer.classList.remove('open');
            hamburger.querySelector('i').className = 'fas fa-bars';
        }
    });
})();



(function initNavbarShadow() {
    const navbar = document.getElementById('navbar');
    if (!navbar) return;

    window.addEventListener('scroll', () => {
        navbar.style.boxShadow = window.scrollY > 20
            ? '0 2px 20px rgba(26,37,24,.08)'
            : 'none';
    }, { passive: true });
})();



window.rahaRevealObserver = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
        if (!entry.isIntersecting) return;
        const el       = entry.target;
        const siblings = el.parentElement
            ? [...el.parentElement.querySelectorAll('.reveal')]
            : [el];
        const idx = siblings.indexOf(el);
        setTimeout(() => el.classList.add('visible'), idx * 85);
        window.rahaRevealObserver.unobserve(el);
    });
}, { threshold: 0.10, rootMargin: '0px 0px -30px 0px' });

document.querySelectorAll('.reveal').forEach(el => window.rahaRevealObserver.observe(el));


(function initFaqAccordion() {
    document.querySelectorAll('.faq-q').forEach(btn => {
        btn.addEventListener('click', () => {
            const item   = btn.closest('.faq-item');
            const isOpen = item.classList.contains('open');
            document.querySelectorAll('.faq-item').forEach(el => el.classList.remove('open'));
            if (!isOpen) item.classList.add('open');
        });
    });
})();



(function initTocSidebar() {
    const tocLinks = document.querySelectorAll('.toc-link[data-target]');
    if (!tocLinks.length) return;

    // Click → smooth scroll
    tocLinks.forEach(link => {
        link.addEventListener('click', () => {
            const target = document.getElementById(link.dataset.target);
            if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
        });
    });

    
    const sections = document.querySelectorAll(
        '.privacy-section[id], .terms-section[id]'
    );
    if (!sections.length) return;

    const io = new IntersectionObserver(entries => {
        entries.forEach(entry => {
            if (!entry.isIntersecting) return;
            tocLinks.forEach(l => l.classList.remove('active'));
            const match = document.querySelector(
                `.toc-link[data-target="${entry.target.id}"]`
            );
            if (match) match.classList.add('active');
        });
    }, { rootMargin: '-20% 0px -70% 0px', threshold: 0 });

    sections.forEach(s => io.observe(s));
})();



(function initSmoothAnchors() {
    document.querySelectorAll('a[href^="#"]').forEach(a => {
        a.addEventListener('click', e => {
            const target = document.querySelector(a.getAttribute('href'));
            if (target) {
                e.preventDefault();
                target.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }
        });
    });
})();