<?php
declare(strict_types=1);
header('X-Content-Type-Options: nosniff');
header('X-Frame-Options: SAMEORIGIN');
header('Referrer-Policy: strict-origin-when-cross-origin');
?><!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>SmartCare – Smart Hospital Management System</title>
    <meta
      name="description"
      content="SmartCare Smart Hospital Management System built with PHP, HTML, CSS, JavaScript, and SQL."
    />
    <link rel="preconnect" href="https://fonts.googleapis.com" />
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
    <link
      href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@500;600&family=Plus+Jakarta+Sans:wght@400;500;600;700&family=Poppins:wght@500;600;700&display=swap"
      rel="stylesheet"
    />
    <link rel="stylesheet" href="assets/css/style.css" />
  </head>
  <body>
    <div id="sc-root"></div>
    <dialog id="sc-modal" class="sc-dialog" aria-modal="true"></dialog>
    <dialog id="sc-confirm-modal" class="sc-dialog sm" aria-modal="true"></dialog>
    <div id="sc-toast-container" class="sc-toast-container" aria-live="polite"></div>
    <script>
      window.SMARTCARE_API_BASE = 'api/index.php?route=';
    </script>
    <script type="module" src="assets/js/app.js"></script>
  </body>
</html>
