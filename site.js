/* Closes the header menu on an outside click or the Escape key. */
function closeMenus(except){document.querySelectorAll('details.modmenu[open]').forEach(function(d){if(d!==except)d.removeAttribute('open')})}
document.addEventListener('click',function(e){var d=e.target.closest&&e.target.closest('details.modmenu');closeMenus(d)});
document.addEventListener('keydown',function(e){if(e.key==='Escape')closeMenus(null)});
