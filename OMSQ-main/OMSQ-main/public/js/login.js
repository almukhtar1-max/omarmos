document.addEventListener('DOMContentLoaded', () => {
  const token = localStorage.getItem('rememberToken');
  if (token) {
      document.getElementById('userId').value = localStorage.getItem('savedUserId');
      document.getElementById('rememberMe').checked = true;
  }
});
