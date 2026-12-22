// Shared JSON shape for every model: "id" instead of "_id", no "__v", no owner id.
export const cleanJSON = {
  virtuals: false,
  versionKey: false,
  transform: (_doc, ret) => {
    ret.id = ret._id.toString();
    delete ret._id;
    delete ret.user;
    delete ret.password;
    return ret;
  },
};
