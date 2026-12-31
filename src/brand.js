// Everything that changes from client to client. After a change run: node tools/brand/make-images.mjs <port of the dev server>
// It makes the link preview picture and the phone icon again.
export const brand = {
  name: 'Locallify',
  link: 'https://locallifyagency.com',            // opened by the logo, top left
  logo: '/brand/locallify-pin.svg',               // file in public/, an SVG without background
  colors: {
    navy: '#101B2D',                              // name, loading screen
    gradient: ['#3E5BF0', '#6F57EC', '#16C0A6'],  // loading bar
  },
  whatsapp: '916000163450',                       // country code and number, digits only
  message: 'Hi Locallify, I saw the 3D house walkthrough and want one for my project.',
  button: 'Get this for your project',
  title: '3D house walkthrough',
  description: 'Walk through this house in 3D, by day and by night.',
  preview: '/brand/preview.jpg',                  // link preview, 1200 x 630
  phoneIcon: '/brand/icon-180.png',
  site: '',                                       // address of this website, such as https://house.example.com. On Vercel it is found by itself
};
export const whatsappLink = `https://wa.me/${brand.whatsapp}?text=${encodeURIComponent(brand.message)}`;
