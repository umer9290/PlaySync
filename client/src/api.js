// the online address comes from VITE_API_URL when the site is built (Render); on your computer it stays localhost
export const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';

// small helper so every page calls the backend the same way
export async function apiRequest(path, method = 'GET', body = null) {
  const token = localStorage.getItem('token');

  const options = {
    method,
    headers: { 'Content-Type': 'application/json' },
  };

  if (token) {
    options.headers.Authorization = 'Bearer ' + token;
  }
  if (body) {
    options.body = JSON.stringify(body);
  }

  const res = await fetch(API_URL + path, options);
  const data = await res.json();

  if (!res.ok) {
    const error = new Error(data.message || 'Something went wrong');
    error.status = res.status;
    throw error;
  }
  return data;
}


// for requests that send files. The browser sets the content type itself.
export async function apiForm(path, method, formData) {
  const token = localStorage.getItem('token');

  const options = { method, headers: {}, body: formData };
  if (token) {
    options.headers.Authorization = 'Bearer ' + token;
  }

  const res = await fetch(API_URL + path, options);
  const data = await res.json();

  if (!res.ok) {
    const error = new Error(data.message || 'Something went wrong');
    error.status = res.status;
    throw error;
  }
  return data;
}